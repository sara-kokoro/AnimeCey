"""Messages Telegram par l'API HTTP des bots (HTML, affiche, boutons).

Utilisable depuis le site même quand le bot Pyrogram y est désactivé (ENABLE_TELEGRAM_BOT=false),
comme services/report_notify.py. Les boutons (callback_data « rq:… ») sont traités par le bot,
qui reçoit les clics même si le message a été envoyé d'un autre serveur : c'est le même jeton.
"""
from __future__ import annotations

import logging

import httpx

from config import settings

logger = logging.getLogger(__name__)

_API = "https://api.telegram.org/bot{token}/{method}"
_username: str | None = None


async def call(method: str, payload: dict | None = None) -> dict | None:
    """Appelle une méthode de l'API des bots. Renvoie « result » ou None en cas d'échec."""
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            r = await client.post(_API.format(token=settings.TELEGRAM_BOT_TOKEN, method=method), json=payload or {})
        data = r.json()
        if not data.get("ok"):
            logger.debug("Telegram %s : %s", method, str(data)[:200])
            return None
        return data.get("result")
    except Exception:  # noqa: BLE001
        logger.debug("Telegram %s impossible", method, exc_info=True)
        return None


async def send(
    chat_id: int | str,
    text: str,
    *,
    keyboard: dict | None = None,
    preview: bool = False,
) -> dict | None:
    """Message texte en HTML. ``keyboard`` = {"inline_keyboard": [[{"text":…, "callback_data":…}]]}."""
    payload: dict = {"chat_id": chat_id, "text": text[:4000], "parse_mode": "HTML", "disable_web_page_preview": not preview}
    if keyboard:
        payload["reply_markup"] = keyboard
    return await call("sendMessage", payload)


async def send_photo(chat_id: int | str, photo_url: str, caption: str, *, keyboard: dict | None = None) -> dict | None:
    """Affiche + légende HTML (1024 caractères au maximum)."""
    payload: dict = {"chat_id": chat_id, "photo": photo_url, "caption": caption[:1024], "parse_mode": "HTML"}
    if keyboard:
        payload["reply_markup"] = keyboard
    return await call("sendPhoto", payload)


async def notify_admins(
    text: str, *, photo_url: str | None = None, keyboard: dict | None = None, preview: bool = False
) -> None:
    """Envoie à chaque admin : avec l'affiche si elle existe (sinon simple message), jamais d'aperçu de lien."""
    for admin_id in settings.TELEGRAM_ADMIN_IDS:
        if photo_url and await send_photo(admin_id, photo_url, text, keyboard=keyboard):
            continue
        await send(admin_id, text, keyboard=keyboard, preview=preview)


async def bot_username() -> str | None:
    global _username
    if _username:
        return _username
    me = await call("getMe")
    _username = (me or {}).get("username")
    return _username
