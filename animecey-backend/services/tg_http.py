"""Messages Telegram par l'API HTTP des bots.

Utilisable depuis le site même quand le bot Pyrogram y est désactivé (ENABLE_TELEGRAM_BOT=false),
comme services/report_notify.py.
"""
from __future__ import annotations

import logging

import httpx

from config import settings

logger = logging.getLogger(__name__)

_API = "https://api.telegram.org/bot{token}/{method}"
_username: str | None = None


async def send(chat_id: int | str, text: str) -> bool:
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(
                _API.format(token=settings.TELEGRAM_BOT_TOKEN, method="sendMessage"),
                json={"chat_id": chat_id, "text": text[:4000], "disable_web_page_preview": False},
            )
        if not r.is_success:
            logger.debug("Telegram sendMessage %s : %s", chat_id, r.text[:200])
        return r.is_success
    except Exception:  # noqa: BLE001
        logger.debug("Telegram sendMessage impossible vers %s", chat_id, exc_info=True)
        return False


async def notify_admins(text: str) -> None:
    for admin_id in settings.TELEGRAM_ADMIN_IDS:
        await send(admin_id, text)


async def bot_username() -> str | None:
    global _username
    if _username:
        return _username
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.get(_API.format(token=settings.TELEGRAM_BOT_TOKEN, method="getMe"))
        _username = (r.json().get("result") or {}).get("username")
    except Exception:  # noqa: BLE001
        logger.debug("getMe impossible", exc_info=True)
    return _username
