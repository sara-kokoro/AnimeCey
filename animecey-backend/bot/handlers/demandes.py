"""/demandes et /demandefait : les recherches sans résultat (site, appli, API).

  /demandes             liste les demandes ouvertes, les plus demandées d'abord
  /demandefait <n°>     marque une demande comme traitée (le titre a été ajouté)
"""

from __future__ import annotations

from pyrogram import Client, filters
from pyrogram.types import Message
from sqlalchemy import select

from bot.handlers.admin import is_admin
from database import async_session
from models_requests import MissingRequest


def _denied(message: Message) -> bool:
    return not message.from_user or not is_admin(message.from_user.id)


def register(bot: Client):

    @bot.on_message(filters.private & filters.command("demandes"))
    async def cmd_demandes(client: Client, message: Message):
        if _denied(message):
            return
        async with async_session() as db:
            rows = (
                await db.execute(
                    select(MissingRequest)
                    .where(MissingRequest.status == "open")
                    .order_by(MissingRequest.count.desc(), MissingRequest.last_at.desc())
                    .limit(30)
                )
            ).scalars().all()
        if not rows:
            return await message.reply("Aucune demande en attente. 🎉")
        lines = [f"🔎 Demandes sans résultat ({len(rows)} affichées)", ""]
        for r in rows:
            src = "API" + (f" · {r.via}" if r.via else "") if r.source == "api" else "site"
            lines.append(f"n°{r.id} · « {r.query} » · ×{r.count} · {src} · {r.last_at:%d/%m}")
        lines += ["", "Ajoute le titre avec /animes ou /movie, puis : /demandefait <n°>"]
        await message.reply("\n".join(lines)[:4000])

    @bot.on_message(filters.private & filters.command("demandefait"))
    async def cmd_demandefait(client: Client, message: Message):
        if _denied(message):
            return
        args = message.command[1:]
        if len(args) != 1 or not args[0].isdigit():
            return await message.reply("Usage : /demandefait <n°>  (voir /demandes)")
        async with async_session() as db:
            row = await db.get(MissingRequest, int(args[0]))
            if not row:
                return await message.reply(f"Aucune demande n°{args[0]}.")
            row.status = "done"
            await db.commit()
            query = row.query
        await message.reply(f"✅ Demande n°{args[0]} traitée : « {query} »")
