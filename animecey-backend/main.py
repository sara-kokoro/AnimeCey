"""Magi-Stream — FastAPI + Pyrogram entrypoint.

Runs both the FastAPI web server and the Pyrogram Telegram bot in the
same asyncio event loop.
"""

from __future__ import annotations

import asyncio
import logging
import os
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from services.httpcache import ResponseCacheMiddleware

from config import settings
from database import init_db

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)  # ses logs contiennent l'URL complète, donc la clé TMDB
logger = logging.getLogger("animecey")


async def _ensure_admin():
    """Crée le compte admin par défaut s'il n'existe aucun admin.

    Ne doit JAMAIS empêcher l'application de démarrer : si le compte existe déjà
    sous un autre rôle, ou si une autre instance l'a créé en même temps, on le
    signale dans les logs et on continue.
    """
    from sqlalchemy import or_, select
    from sqlalchemy.exc import IntegrityError
    from database import async_session
    from models import User, UserRole
    from auth import hash_password

    admin_email = os.getenv("ADMIN_EMAIL", "admin@animecey.app")
    admin_password = os.getenv("ADMIN_PASSWORD")
    if not admin_password:
        logger.warning(
            "ADMIN_PASSWORD n'est pas défini : mot de passe par défaut utilisé. "
            "Définis ADMIN_PASSWORD dans les variables d'environnement."
        )
        admin_password = "m@cabre"

    async with async_session() as db:
        has_admin = (
            await db.execute(select(User.id).where(User.role == UserRole.admin).limit(1))
        ).first()
        if has_admin:
            logger.info("Admin account already exists, skipping.")
            return

        taken = (
            await db.execute(
                select(User.id, User.role)
                .where(or_(User.username == "admin", User.email == admin_email))
                .limit(1)
            )
        ).first()
        if taken:
            # On ne promeut jamais automatiquement ce compte : l'inscription est ouverte,
            # il pourrait appartenir à quelqu'un d'autre.
            logger.warning(
                "Aucun compte n'a le rôle admin, mais le compte id=%s (rôle actuel : %s) occupe "
                "déjà le nom « admin » ou l'email %s. Création ignorée. Si ce compte est le tien : "
                "UPDATE users SET role='admin' WHERE id=%s;",
                taken.id, getattr(taken.role, "value", taken.role), admin_email, taken.id,
            )
            return

        db.add(
            User(
                username="admin",
                email=admin_email,
                password_hash=hash_password(admin_password),
                role=UserRole.admin,
            )
        )
        try:
            await db.commit()
            logger.info("Default admin created — %s", admin_email)
        except IntegrityError:
            await db.rollback()
            logger.info("Admin déjà créé en parallèle par une autre instance, on continue.")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initialising database...")
    try:
        # Plafond global : un blocage réseau ou de verrou ne doit jamais empêcher le serveur d'ouvrir son port
        await asyncio.wait_for(init_db(), timeout=60)
        logger.info("Database ready.")
    except Exception as exc:  # noqa: BLE001
        logger.error("Initialisation de la base impossible ou trop longue (%s : %r) : le serveur démarre quand même.", type(exc).__name__, exc)
    try:
        await asyncio.wait_for(_ensure_admin(), timeout=20)
    except Exception:  # noqa: BLE001 — jamais bloquer le démarrage pour le compte admin
        logger.exception("Vérification du compte admin impossible, l'application démarre quand même.")

    bot_running = False
    if settings.ENABLE_TELEGRAM_BOT and settings.TELEGRAM_BOT_TOKEN and settings.TELEGRAM_API_ID:
        # Clean up stale Pyrogram session files (prevents auth key errors after restart)
        import glob
        for stale in glob.glob("*.session*"):
            try:
                os.remove(stale)
                logger.info("Cleaned up stale session file: %s", stale)
            except OSError:
                pass

        try:
            from bot.client import bot
            from bot.handlers import register_all

            register_all(bot)

            from services.botpool import register_pool_command
            register_pool_command(bot)  # /pool : état des bots de streaming

            from bot.channel_peer import ensure_channel_peer, register_channel_logger
            register_channel_logger(bot)

            logger.info("Starting Telegram bot...")
            await bot.start()
            bot_running = True
            await ensure_channel_peer(bot)
            logger.info("Bot started: @%s", bot.me.username if bot.me else "unknown")
        except Exception as exc:
            logger.warning("Telegram bot failed to start: %s. API will run without bot.", exc)
    else:
        logger.info("Telegram bot disabled (ENABLE_TELEGRAM_BOT=false).")

    # Compte utilisateur MTProto (lecture des canaux privés pour la recherche de l'API) : facultatif
    user_running = False
    try:
        from services import mtproto_user
        user_running = await asyncio.wait_for(mtproto_user.start(), timeout=90)
    except Exception as exc:  # noqa: BLE001 — jamais bloquer le démarrage
        logger.warning("Compte MTProto indisponible : %s", exc)

    # Bots de streaming (HELPER_BOT_TOKENS) : démarrent en arrière-plan, indépendamment du bot principal
    from services import botpool
    botpool.start_background()

    # Synchronisation périodique des liens TMCooper
    from services import tmcooper_sync
    tmcooper_sync.start_loop()

    # Import automatique du catalogue (démarrage + refresh périodique)
    from services import catalog_sync
    catalog_sync.start_loop()

    # Calendrier des sorties (FRAnime) + alertes épinglées aux admins
    from services import calendar_sync
    calendar_sync.start_loop()

    # Sorties TMDB (films et séries) : relevé tous les 3 jours + alerte aux admins le jour J
    from services import tmdb_releases
    tmdb_releases.start_loop()

    # Demandes de titres : clôture automatique quand le titre arrive dans le catalogue
    from services import request_autoclose
    request_autoclose.start_loop()

    # Autres noms des animés (recherche floue) : rattrapage en arrière-plan
    from services import aliases as _aliases
    _aliases.start_backfill()

    yield

    await request_autoclose.stop_loop()
    await tmdb_releases.stop_loop()
    await calendar_sync.stop_loop()
    await catalog_sync.stop_loop()
    await tmcooper_sync.stop_loop()

    await botpool.stop_background()

    if user_running:
        from services import mtproto_user
        await mtproto_user.stop()

    if bot_running:
        logger.info("Stopping Telegram bot...")
        from bot.client import bot
        await bot.stop()
    logger.info("Shutdown complete.")


app = FastAPI(
    title="Magi-Stream API",
    version="1.0.0",
    description="API backend for Magi-Stream anime streaming platform",
    lifespan=lifespan,
)

app.add_middleware(ResponseCacheMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ────────────────────────────────────────────────────────────

from routers import admin, anilist, animes, auth, comments, episodes, folders, notifications, push, reports, search, tmcooper, tmdb, users  # noqa: E402
from routers import ads as ads_router, app_notifications as app_notifications_router, track as track_router  # noqa: E402
from routers import calendar as calendar_router  # noqa: E402
from routers import catalog as catalog_router  # noqa: E402
from routers import requests as requests_router  # noqa: E402
from routers import plans as plans_router, profiles as profiles_router  # noqa: E402
import models_app  # noqa: E402,F401  (tables de l'App : sessions, profils, plans…)
from routers import blog as blog_router  # noqa: E402
from routers import apikeys_admin as apikeys_admin_router, public_api as public_api_router  # noqa: E402

app.include_router(auth.router, prefix="/api/auth", tags=["Auth"])
app.include_router(animes.router, prefix="/api/animes", tags=["Animes"])
app.include_router(episodes.router, prefix="/api/episodes", tags=["Episodes"])
app.include_router(comments.router, prefix="/api/comments", tags=["Comments"])
app.include_router(users.router, prefix="/api/users", tags=["Users"])
app.include_router(notifications.router, prefix="/api/notifications", tags=["Notifications"])
app.include_router(push.router, prefix="/api/push", tags=["Push"])
app.include_router(reports.router, prefix="/api/reports", tags=["Reports"])
app.include_router(search.router, prefix="/api/search", tags=["Search"])
app.include_router(requests_router.router, prefix="/api/requests", tags=["Requests"])
app.include_router(plans_router.router, prefix="/api/plans", tags=["Plans"])
app.include_router(profiles_router.router, prefix="/api/profiles", tags=["Profiles"])
app.include_router(folders.router, prefix="/api/admin/folders", tags=["Admin - Folders"])
app.include_router(apikeys_admin_router.router, prefix="/api/admin/api-keys", tags=["Admin - API keys"])
app.include_router(blog_router.admin_router, prefix="/api/admin/blog", tags=["Admin - Blog"])
app.include_router(admin.router, prefix="/api/admin", tags=["Admin"])
app.include_router(tmcooper.router, prefix="/api/admin/tmcooper", tags=["Admin - TMCooper"])
app.include_router(tmdb.router, prefix="/api/tmdb", tags=["TMDB"])
app.include_router(anilist.router, prefix="/api/anilist", tags=["AniList"])
app.include_router(catalog_router.router, prefix="/api/catalog", tags=["Catalog"])
app.include_router(calendar_router.router, prefix="/api/calendar", tags=["Calendar"])
app.include_router(blog_router.router, prefix="/api/blog", tags=["Blog"])
app.include_router(ads_router.router, prefix="/api/ads", tags=["Ads"])
app.include_router(track_router.router, prefix="/api/track", tags=["Track"])
app.include_router(app_notifications_router.router, prefix="/api/app-notifications", tags=["App notifications"])
app.include_router(public_api_router.router, prefix="/api/v1", tags=["API privée MagiStream"])


@app.get("/api/health")
async def health():
    return {"status": "ok"}


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port)
