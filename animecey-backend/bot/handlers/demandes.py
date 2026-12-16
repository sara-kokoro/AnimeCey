"""/demandes et /demandefait : les titres demandés (recherches sans résultat du site, de l'appli et de l'API).

  /demandes                       liste les demandes ouvertes, les plus demandées d'abord
  /demandefait <n°> [<n°> …]      approuve : le titre a été ajouté. Les personnes qui ont choisi Telegram reçoivent le
                                  message avec l'affiche (compte MTProto) ; pour les e-mails, le bot te donne la liste
                                  et le message à envoyer toi-même (plusieurs d'un coup : 12 15 18-20 ou 12,15)
  /demandefait revoque <n°> …     révoque : demande refusée, mêmes règles pour prévenir les personnes
  /demandefait revoque! <n°> …    pareil, sans prévenir personne

Les demandes faites depuis une fiche TMDB se ferment aussi toutes seules quand le titre est ajouté
(services/request_autoclose.py).
"""

from __future__ import annotations

import asyncio
import logging

from pyrogram import Client, filters
from pyrogram.types import Message
from sqlalchemy import func, select

from bot.handlers.admin import is_admin, split_message
from database import async_session
from models_requests import MissingRequest, RequestSubscriber
from services import media_requests

_REVOKE = {"revoque", "revoquer", "révoque", "révoquer", "refuse", "refuser"}
_REVOKE_SILENT = {"revoque!", "revoquer!", "révoque!", "révoquer!", "refuse!", "refuser!"}
USAGE = (
    "Usage :\n"
    "• /demandefait 12 15 18-20 → approuve (et prévient les personnes en attente)\n"
    "• /demandefait revoque 12 15 → révoque (refus, les personnes sont prévenues)\n"
    "• /demandefait revoque! 12 15 → révoque sans prévenir\n"
    "Les numéros sont dans /demandes."
)

logger = logging.getLogger(__name__)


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
            waiting = dict(
                (
                    await db.execute(
                        select(RequestSubscriber.request_id, func.count())
                        .where(RequestSubscriber.request_id.in_([r.id for r in rows] or [-1]))
                        .where(RequestSubscriber.notified_at.is_(None))
                        .group_by(RequestSubscriber.request_id)
                    )
                ).all()
            )
        if not rows:
            return await message.reply("Aucune demande en attente. 🎉")
        lines = [f"🔎 Demandes ({len(rows)} affichées)", ""]
        for r in rows:
            src = "API" + (f" · {r.via}" if r.via else "") if r.source == "api" else "site"
            kind = ""
            if r.tmdb_id:
                kind = " · film" if r.media_type == "movie" else " · série"
                kind += f" {r.year}" if r.year else ""
            n = waiting.get(r.id)
            people = f" · 🔔 {n} à prévenir" if n else ""
            lines.append(f"n°{r.id} · « {r.query} »{kind} · ×{r.count} · {src}{people} · {r.last_at:%d/%m}")
        lines += ["", "Ajoute le titre avec /animes ou /movie, puis : /demandefait <n°> [<n°> …]", "Refuser : /demandefait revoque <n°> …"]
        await message.reply("\n".join(lines)[:4000])

    @bot.on_message(filters.private & filters.command("demandefait"))
    async def cmd_demandefait(client: Client, message: Message):
        if _denied(message):
            return
        args = message.command[1:]
        revoke = silent = False
        if args and args[0].lower() in _REVOKE | _REVOKE_SILENT:
            revoke, silent = True, args[0].lower() in _REVOKE_SILENT
            args = args[1:]
        try:
            ids = media_requests.parse_ids(args)
        except ValueError as bad:
            return await message.reply(f"« {bad} » n'est pas un numéro.\n\n{USAGE}")
        if not ids:
            return await message.reply(USAGE)

        done, missing = [], []
        async with async_session() as db:
            for rid in ids:
                row = await db.get(MissingRequest, rid)
                if not row:
                    missing.append(rid)
                    continue
                row.status = "refused" if revoke else "done"
                await db.commit()
                done.append(rid)
        out = [f"🚫 {len(done)} demande(s) révoquée(s)" if revoke else f"✅ {len(done)} demande(s) approuvée(s)"]
        if missing:
            out.append("Introuvable : " + ", ".join(f"n°{m}" for m in missing))
        if done and not silent:
            out.append("Je préviens les personnes en attente, compte rendu dans un instant…")
        await message.reply("\n".join(out))
        if done and not silent:
            asyncio.create_task(_deliver_and_report(message, done, available=not revoke))


async def _deliver_and_report(message: Message, ids: list[int], available: bool) -> None:
    """Envoie les messages Telegram (un par un, avec une pause) puis renvoie le compte rendu à l'admin."""
    blocks: list[str] = []
    try:
        async with async_session() as db:
            for rid in ids:
                row = await db.get(MissingRequest, rid)
                if not row:
                    continue
                res = await media_requests.deliver(db, row, available=available)
                blocks.append(media_requests.report_text(row, res, available))
    except Exception:  # noqa: BLE001
        logger.exception("envoi des notifications de demandes impossible")
        blocks.append("⚠️ Une erreur est survenue pendant l'envoi. Regarde les journaux du serveur.")
    for part in split_message("\n\n".join(blocks) or "Personne à prévenir."):
        await message.reply(part)
