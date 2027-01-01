"""/genres : remet à jour les genres des titres (AniList puis MAL pour les animés, IMDb pour les films et séries).

  /genres            les titres pas encore traités (nouveaux compris)
  /genres tout       tous les titres, même déjà traités
  /genres <n°>       un seul titre
"""
from __future__ import annotations

import asyncio
import logging

from pyrogram import Client, filters
from pyrogram.types import Message
from sqlalchemy import select

from bot.handlers.admin import is_admin
from database import async_session
from models import Anime
from services import genres as gsvc

logger = logging.getLogger(__name__)
_running = False


async def _run(message: Message, ids: list[int]):
    global _running
    done = changed = 0
    by = {"anilist": 0, "mal": 0, "imdb": 0}
    try:
        for i, aid in enumerate(ids, 1):
            async with async_session() as db:
                a = await db.get(Anime, aid)
                if a is None:
                    continue
                res = await gsvc.for_title(a)
                if res:
                    a.genres, a.genres_src = res[0], res[1]
                    by[res[1]] += 1
                    changed += 1
                    await db.commit()
                done += 1
            await asyncio.sleep(1.2)  # AniList et Jikan limitent le débit
            if i % 50 == 0:
                await message.reply(f"⏳ Genres : {i}/{len(ids)} traités, {changed} mis à jour")
        await message.reply(
            f"✅ <b>Genres terminés</b> : {changed}/{done} mis à jour\nAniList {by['anilist']} · MyAnimeList {by['mal']} · IMDb {by['imdb']}\n"
            "Les autres gardent leurs genres actuels.", parse_mode="html",
        )
    finally:
        _running = False


def register(bot: Client):
    @bot.on_message(filters.private & filters.command("genres"))
    async def cmd_genres(client: Client, message: Message):
        global _running
        if not message.from_user or not is_admin(message.from_user.id):
            return
        if _running:
            return await message.reply("Une remise à jour des genres est déjà en cours.")
        arg = (message.command[1] if len(message.command) > 1 else "").lower()
        async with async_session() as db:
            q = select(Anime.id)
            if arg.isdigit():
                q = q.where(Anime.id == int(arg))
            elif arg != "tout":
                q = q.where(Anime.genres_src.is_(None))
            ids = (await db.execute(q.order_by(Anime.id))).scalars().all()
        if not ids:
            return await message.reply("Rien à faire : tous les titres sont déjà traités. (/genres tout pour tout refaire)")
        _running = True
        await message.reply(f"🎭 Je remets à jour les genres de {len(ids)} titre(s) (environ {len(ids) * 1.5 / 60:.0f} min). Je te préviens à la fin.")
        asyncio.create_task(_run(message, ids))
