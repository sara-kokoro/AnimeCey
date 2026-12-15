"""Client MTProto du COMPTE UTILISATEUR (le tien) : lit les canaux privés dont tu es membre.

Un bot ne peut lire un canal que s'il en est administrateur (limite de 50 admins). Ton compte, lui, lit tous
les canaux auxquels il est abonné. Activé seulement si TELEGRAM_USER_SESSION est renseignée (voir
outils/3-session-mtproto.py). Sans elle, rien ne change : la fonction est simplement inactive.
"""
from __future__ import annotations

import logging

from pyrogram import Client
from pyrogram.enums import ParseMode

from config import settings

logger = logging.getLogger("animecey.mtproto_user")

user: Client | None = None
user_id: int | None = None


def enabled() -> bool:
    return bool(settings.TELEGRAM_USER_SESSION)


def client() -> Client | None:
    """Le client s'il est connecté, sinon None."""
    return user if user is not None and user.is_connected else None


async def start() -> bool:
    global user, user_id
    if not enabled():
        logger.info("Compte utilisateur MTProto désactivé (TELEGRAM_USER_SESSION vide).")
        return False
    try:
        # Import ICI et pas en haut du fichier : bot.client crée le Client du bot à l'import. En haut du fichier,
        # il serait importé au chargement de main.py (via routers/public_api), AVANT que la boucle asyncio
        # d'uvicorn existe : le dispatcher du bot serait alors rattaché à une boucle morte et ne traiterait rien.
        import bot.client  # noqa: F401 — applique aussi le correctif des ids de canaux récents

        c = Client(
            "animecey_user",
            api_id=settings.TELEGRAM_API_ID,
            api_hash=settings.TELEGRAM_API_HASH,
            session_string=settings.TELEGRAM_USER_SESSION,
            in_memory=True,
            sleep_threshold=900,
            parse_mode=ParseMode.DISABLED,
        )
        from services import channel_index
        channel_index.register_live(c)          # indexation en direct des nouveaux fichiers
        await c.start()
        me = await c.get_me()
        user, user_id = c, me.id
        # Remplit le cache des canaux (access_hash) : sinon CHANNEL_INVALID après chaque redémarrage.
        n = 0
        async for _ in c.get_dialogs(limit=500):
            n += 1
        logger.info("Compte MTProto connecté (%s dialogues chargés).", n)
        return True
    except Exception as exc:  # noqa: BLE001
        hint = (" — la session n'a pas le bon format : régénère-la avec outils/3-session-mtproto.py et colle UNIQUEMENT la chaîne "
                "après le « = », sans coupure ni espace") if "unpack" in str(exc) or "Incorrect padding" in str(exc) else ""
        logger.error("Compte MTProto impossible à démarrer : %s%s", exc, hint)
        user = None
        return False


async def stop() -> None:
    global user
    if user is not None:
        try:
            await user.stop()
        except Exception:  # noqa: BLE001
            pass
        user = None