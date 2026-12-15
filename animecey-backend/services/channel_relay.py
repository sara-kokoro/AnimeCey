"""Envoie un fichier d'un canal privé à un utilisateur Telegram, via le compte MTProto puis le bot.

Pourquoi un relais : le bot ne peut pas lire le canal (il n'y est pas admin). Ton compte, lui, peut. Il copie donc le
fichier vers le bot (conversation privée compte -> bot, avec un jeton dans la légende), le bot récupère le file_id et
l'envoie à la bonne personne avec une légende propre. Le jeton est à usage unique et ne vit que quelques secondes.

Condition : ton compte doit avoir ouvert une fois @<bot> et envoyé /start (sinon Telegram refuse la copie).
"""
from __future__ import annotations

import asyncio
import logging
import secrets
from dataclasses import dataclass

from pyrogram import Client, filters

from services import mtproto_user

logger = logging.getLogger("animecey.channel_relay")

_TIMEOUT = 90.0
_PREFIX = "relay:"


class RelayError(Exception):
    def __init__(self, status: int, detail: str):
        super().__init__(detail)
        self.status, self.detail = status, detail


@dataclass
class _Pending:
    chat_id: int
    caption: str
    fut: "asyncio.Future[int | None]"


_pending: dict[str, _Pending] = {}


async def deliver(tg_chat_id: int, message_id: int, chat_id: int, caption: str) -> int | None:
    """Renvoie l'id du message envoyé à `chat_id`. Lève RelayError (status HTTP + texte)."""
    user = mtproto_user.client()
    if user is None:
        raise RelayError(503, "La lecture des canaux n'est pas disponible pour le moment")
    from bot.client import bot
    if not bot.is_connected or bot.me is None:
        raise RelayError(503, "Le bot Telegram n'est pas disponible pour le moment")

    token = secrets.token_hex(6)
    fut: asyncio.Future = asyncio.get_running_loop().create_future()
    _pending[token] = _Pending(chat_id=chat_id, caption=caption[:1000], fut=fut)
    try:
        await user.copy_message(chat_id=bot.me.username, from_chat_id=tg_chat_id, message_id=message_id, caption=_PREFIX + token)
        return await asyncio.wait_for(fut, _TIMEOUT)
    except asyncio.TimeoutError:
        raise RelayError(504, "Le fichier n'est pas arrivé à temps, réessaie dans un instant")
    except RelayError:
        raise
    except Exception as exc:  # noqa: BLE001
        name = type(exc).__name__
        logger.warning("relais impossible : %s %s", name, exc)
        if "Forward" in name or "Restricted" in name or "NoForwards" in name:
            raise RelayError(422, "Ce canal interdit la copie de ses fichiers")
        if name in {"PeerIdInvalid", "UserIsBlocked", "UserPrivacyRestricted"}:
            raise RelayError(503, "Le compte de lecture doit d'abord démarrer le bot (/start)")
        raise RelayError(502, "Envoi Telegram impossible pour le moment")
    finally:
        _pending.pop(token, None)


def _from_user_account(_, __, message) -> bool:  # noqa: ANN001
    return bool(
        message.from_user and mtproto_user.user_id and message.from_user.id == mtproto_user.user_id
        and (message.caption or "").startswith(_PREFIX)
    )


def register_bot(bot: Client) -> None:
    """Côté bot : reçoit la copie envoyée par le compte, puis la renvoie au destinataire."""

    @bot.on_message(filters.private & filters.create(_from_user_account), group=-10)
    async def _relay(client: Client, message):  # noqa: ANN001
        token = (message.caption or "")[len(_PREFIX):].strip()
        entry = _pending.get(token)
        try:
            if entry is not None and not entry.fut.done():
                media = message.document or message.video or message.audio or message.animation
                if media is None:
                    entry.fut.set_exception(RelayError(502, "Le message copié ne contient pas de fichier"))
                else:
                    sent = await client.send_cached_media(entry.chat_id, media.file_id, caption=entry.caption)
                    entry.fut.set_result(getattr(sent, "id", None))
        except Exception as exc:  # noqa: BLE001
            name = type(exc).__name__
            if entry is not None and not entry.fut.done():
                if name in {"PeerIdInvalid", "UserIsBlocked", "ChatWriteForbidden", "UserDeactivated", "InputUserDeactivated"}:
                    entry.fut.set_exception(RelayError(
                        422, "@AnimeCey_Bot ne peut pas écrire dans cette conversation : le destinataire doit d'abord démarrer le bot"))
                else:
                    entry.fut.set_exception(RelayError(502, "Envoi Telegram impossible pour le moment"))
        finally:
            message.stop_propagation()   # ce message ne doit JAMAIS être pris pour un upload d'épisode par les autres handlers
