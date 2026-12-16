"""Clôture automatique des demandes de titres.

Toutes les 3 minutes : une demande faite depuis une fiche TMDB dont le titre est maintenant dans le catalogue
(même ``tmdb_id``) passe en « done », les personnes en attente sont prévenues (Telegram avec l'affiche ; les
e-mails sont listés pour l'admin) et l'admin reçoit le compte rendu dans le bot.

Ne tourne que là où le bot est actif (ENABLE_TELEGRAM_BOT) : c'est là que vit le compte MTProto qui écrit aux gens.
Le passage « open → done » est atomique : même avec deux serveurs, une demande n'est traitée qu'une fois.
"""
from __future__ import annotations

import asyncio
import logging

from sqlalchemy import exists, select, update

from config import settings
from database import async_session
from models import Anime
from models_requests import MissingRequest
from services import media_requests, tg_http

logger = logging.getLogger("animecey.request_autoclose")

TICK_SEC = 180
START_DELAY_SEC = 60
_task: asyncio.Task | None = None


async def run_once() -> int:
    """Ferme les demandes dont le titre vient d'arriver. Renvoie leur nombre."""
    done = 0
    async with async_session() as db:
        ids = (
            await db.execute(
                select(MissingRequest.id).where(
                    MissingRequest.status == "open",
                    MissingRequest.tmdb_id.is_not(None),
                    exists().where(Anime.tmdb_id == MissingRequest.tmdb_id),
                )
            )
        ).scalars().all()
        for rid in ids:
            claimed = await db.execute(
                update(MissingRequest).where(MissingRequest.id == rid, MissingRequest.status == "open").values(status="done")
            )
            await db.commit()
            if claimed.rowcount != 1:
                continue  # un autre serveur ou /demandefait l'a déjà pris
            row = (
                await db.execute(select(MissingRequest).where(MissingRequest.id == rid).execution_options(populate_existing=True))
            ).scalar_one()
            res = await media_requests.deliver(db, row, available=True)
            await tg_http.notify_admins("🤖 Demande clôturée automatiquement (le titre est dans le catalogue)\n" + media_requests.report_text(row, res, True))
            done += 1
    return done


async def _loop() -> None:
    await asyncio.sleep(START_DELAY_SEC)
    while True:
        try:
            n = await run_once()
            if n:
                logger.info("%d demande(s) clôturée(s) automatiquement", n)
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 — la boucle ne doit jamais s'arrêter
            logger.exception("clôture automatique des demandes impossible")
        await asyncio.sleep(TICK_SEC)


def start_loop() -> None:
    global _task
    if not settings.ENABLE_TELEGRAM_BOT:
        logger.info("Clôture automatique des demandes désactivée (bot Telegram inactif sur ce serveur).")
        return
    if _task is None or _task.done():
        _task = asyncio.create_task(_loop(), name="request-autoclose")


async def stop_loop() -> None:
    global _task
    if _task is not None and not _task.done():
        _task.cancel()
        try:
            await _task
        except asyncio.CancelledError:
            pass
    _task = None
