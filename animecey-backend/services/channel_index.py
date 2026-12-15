"""Scanne les canaux Telegram (via le compte MTProto) et enregistre chaque fichier avec ce que le parseur en comprend."""
from __future__ import annotations

import asyncio
import logging
import time
from datetime import datetime, timezone
from typing import Awaitable, Callable, Optional

from pyrogram import Client, filters
from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert

from database import async_session
from models_channels import ChannelFile, ChannelSource
from services import mtproto_user
from services.media_name import parse_pair

logger = logging.getLogger("animecey.channel_index")

_BATCH = 200
_scan_lock = asyncio.Lock()          # un seul scan à la fois (ménage la base et Telegram)
_scanning: set[int] = set()

Progress = Callable[[str], Awaitable[None]]


def _media(message):
    return message.document or message.video or message.audio or message.animation


def build_row(channel_id: int, message) -> Optional[dict]:
    """Ligne ChannelFile pour un message, ou None si ce n'est pas un fichier."""
    media = _media(message)
    if media is None:
        return None
    file_name = getattr(media, "file_name", None)
    caption = message.caption or ""
    rel = parse_pair(caption, file_name)
    # texte lisible complet (légende + nom) : sert quand le titre n'a pas pu être compris
    from services.media_name import norm
    search = norm(f"{caption} {file_name or ''}")[:4000]
    posted = message.date if getattr(message, "date", None) else None
    return {
        "channel_id": channel_id,
        "message_id": message.id,
        "file_unique_id": getattr(media, "file_unique_id", None),
        "file_name": (file_name or None) and file_name[:500],
        "caption": caption[:4000] or None,
        "size": getattr(media, "file_size", None),
        "duration": getattr(media, "duration", None),
        "title": (rel.title or None) and rel.title[:300],
        "title_norm": rel.title_norm[:300],
        "search_text": search,
        "year": rel.year,
        "season": rel.season,
        "episode": rel.episode,
        "episode_end": rel.episode_end,
        "kind": rel.kind,
        "language": rel.lang,
        "languages": ",".join(rel.languages)[:80] or None,
        "quality": rel.quality,
        "confidence": rel.confidence,
        "posted_at": posted.replace(tzinfo=timezone.utc) if posted is not None and posted.tzinfo is None else posted,
    }


async def _flush(rows: list[dict]) -> None:
    if not rows:
        return
    stmt = pg_insert(ChannelFile).values(rows)
    update_cols = {c: getattr(stmt.excluded, c) for c in rows[0] if c not in ("channel_id", "message_id")}
    stmt = stmt.on_conflict_do_update(constraint="uq_channel_files_msg", set_=update_cols)
    async with async_session() as db:
        await db.execute(stmt)
        await db.commit()


async def scan_channel(channel_id: int, full: bool = False, progress: Progress | None = None) -> dict:
    """Parcourt le canal du plus récent au plus ancien. Sans `full`, s'arrête au dernier message déjà vu."""
    user = mtproto_user.client()
    if user is None:
        raise RuntimeError("Le compte MTProto n'est pas connecté (TELEGRAM_USER_SESSION).")
    async with async_session() as db:
        chan = await db.get(ChannelSource, channel_id)
        if chan is None:
            raise RuntimeError(f"Canal n°{channel_id} introuvable.")
        tg_id, title, last_seen = chan.tg_chat_id, chan.title, (0 if full else chan.last_scan_msg_id)

    if channel_id in _scanning:
        raise RuntimeError(f"« {title} » est déjà en cours de scan.")
    _scanning.add(channel_id)
    stats = {"messages": 0, "files": 0, "title": title}
    try:
        async with _scan_lock:
            newest: int | None = None
            batch: list[dict] = []
            last_report = time.monotonic()
            async for msg in user.get_chat_history(tg_id):
                if newest is None:
                    newest = msg.id
                if msg.id <= last_seen:
                    break
                stats["messages"] += 1
                row = build_row(channel_id, msg)
                if row:
                    batch.append(row)
                    stats["files"] += 1
                if len(batch) >= _BATCH:
                    await _flush(batch)
                    batch = []
                if progress and time.monotonic() - last_report > 4:
                    last_report = time.monotonic()
                    await progress(f"⏳ {title} : {stats['messages']} messages lus, {stats['files']} fichiers")
            await _flush(batch)
            async with async_session() as db:
                values: dict = {"last_scan_at": datetime.now(timezone.utc)}
                if newest is not None:
                    values["last_scan_msg_id"] = max(newest, last_seen)
                await db.execute(update(ChannelSource).where(ChannelSource.id == channel_id).values(**values))
                await db.commit()
    finally:
        _scanning.discard(channel_id)
    return stats


# ── Indexation en direct : un nouveau fichier posté dans un canal est ajouté sans relancer de scan ──────────
_ids_cache: tuple[float, dict[int, int]] = (0.0, {})


async def _enabled_channels() -> dict[int, int]:
    """{ tg_chat_id : id du canal } des canaux activés (rafraîchi toutes les 60 s)."""
    global _ids_cache
    at, data = _ids_cache
    if time.monotonic() - at < 60 and data:
        return data
    async with async_session() as db:
        rows = (await db.execute(select(ChannelSource.tg_chat_id, ChannelSource.id).where(ChannelSource.enabled.is_(True)))).all()
    _ids_cache = (time.monotonic(), {tg: cid for tg, cid in rows})
    return _ids_cache[1]


def invalidate_cache() -> None:
    global _ids_cache
    _ids_cache = (0.0, {})


def register_live(client: Client) -> None:
    async def _index(_, message):  # noqa: ANN001
        try:
            cid = (await _enabled_channels()).get(message.chat.id)
            if cid is None:
                return
            row = build_row(cid, message)
            if row:
                await _flush([row])
        except Exception:  # noqa: BLE001 — l'indexation en direct ne doit jamais faire planter le client
            logger.exception("indexation en direct impossible")

    client.on_message(filters.channel)(_index)
    client.on_edited_message(filters.channel)(_index)


async def file_counts() -> dict[int, int]:
    from sqlalchemy import func
    async with async_session() as db:
        rows = (await db.execute(select(ChannelFile.channel_id, func.count(ChannelFile.id)).group_by(ChannelFile.channel_id))).all()
    return {cid: n for cid, n in rows}
