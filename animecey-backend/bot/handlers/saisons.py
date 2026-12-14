"""/saisons, /nomsaison, /nomauto : donner un nom aux saisons, sagas et films d'un animé.

  /saisons <n° animé>                       liste des saisons et de leur nom
  /nomsaison <n° animé> <n° saison> <nom>   nom choisi à la main (« reset » à la place du nom = nom d'origine)
  /nomauto <n° animé> [ok]                  noms exacts depuis TMDB : aperçu, puis « ok » pour appliquer

Le nom s'affiche sur les boutons de saison du site (et dans l'API). Le libellé d'origine reste en base :
il n'est jamais perdu et le travail interne (vignettes, sources) ne dépend pas du nom affiché.
"""

from __future__ import annotations

import logging
import re

from pyrogram import Client, filters
from pyrogram.types import Message
from sqlalchemy import select

from bot.handlers.admin import is_admin
from database import async_session
from models import Anime
from models_catalog import AnimeSeason
from services import httpcache, tmdb

logger = logging.getLogger(__name__)

_NUM_RE = re.compile(r"^(?:saison|saga|arc)(\d+)")
# Noms TMDB sans intérêt (« Saison 3 », « Specials »...) : on ne les applique pas.
_GENERIC_RE = re.compile(r"^(saisons?|seasons?|sagas?|arcs?|sp[ée]cials?|sp[ée]ciaux|[ée]pisodes? sp[ée]ciaux?)\s*\d*$", re.I)


def _display(s: AnimeSeason) -> str:
    return s.custom_name or s.label


def _denied(message: Message) -> bool:
    return not message.from_user or not is_admin(message.from_user.id)


async def _load(db, anime_id: int):
    anime = await db.get(Anime, anime_id)
    if not anime:
        return None, []
    seasons = (
        await db.execute(select(AnimeSeason).where(AnimeSeason.anime_id == anime_id).order_by(AnimeSeason.season_number))
    ).scalars().all()
    return anime, list(seasons)


def register(bot: Client):

    @bot.on_message(filters.private & filters.command("saisons"))
    async def cmd_saisons(client: Client, message: Message):
        if _denied(message):
            return
        args = message.command[1:]
        if len(args) != 1 or not args[0].isdigit():
            return await message.reply("Usage : /saisons <n° animé>  (le n° est celui de la fiche)")
        async with async_session() as db:
            anime, seasons = await _load(db, int(args[0]))
        if not anime:
            return await message.reply(f"Aucun animé n°{args[0]}.")
        if not seasons:
            return await message.reply(f"« {anime.title} » n'a pas de saisons enregistrées.")
        lines = [f"🏷 {anime.title}", ""]
        for s in seasons:
            shown = f"{s.custom_name}  (origine : {s.label})" if s.custom_name else s.label
            lines.append(f"{s.season_number}. {shown}")
        lines += ["", "Changer un nom : /nomsaison <n° animé> <n° saison> <nom>"]
        await message.reply("\n".join(lines)[:4000])

    @bot.on_message(filters.private & filters.command("nomsaison"))
    async def cmd_nomsaison(client: Client, message: Message):
        if _denied(message):
            return
        args = message.command[1:]
        if len(args) < 3 or not args[0].isdigit() or not args[1].isdigit():
            return await message.reply(
                "Usage : /nomsaison <n° animé> <n° saison> <nom>\n"
                "Ex. : /nomsaison 10 1 East Blue\n"
                "Pour revenir au nom d'origine : /nomsaison 10 1 reset"
            )
        anime_id, number = int(args[0]), int(args[1])
        name = " ".join(args[2:]).strip()
        async with async_session() as db:
            anime, seasons = await _load(db, anime_id)
            if not anime:
                return await message.reply(f"Aucun animé n°{anime_id}.")
            row = next((s for s in seasons if s.season_number == number), None)
            if not row:
                return await message.reply(f"« {anime.title} » n'a pas de saison n°{number}. Voir /saisons {anime_id}.")
            if name.lower() == "reset":
                row.custom_name = None
            else:
                row.custom_name = name[:255]
            await db.commit()
        httpcache.clear()
        if name.lower() == "reset":
            return await message.reply(f"↩️ Nom d'origine rétabli : {row.label}")
        await message.reply(f"✅ {anime.title} · saison {number} s'affiche maintenant : {name[:255]}")

    @bot.on_message(filters.private & filters.command("nomauto"))
    async def cmd_nomauto(client: Client, message: Message):
        if _denied(message):
            return
        args = message.command[1:]
        if not args or not args[0].isdigit() or len(args) > 2 or (len(args) == 2 and args[1].lower() != "ok"):
            return await message.reply("Usage : /nomauto <n° animé>  (aperçu)\n         /nomauto <n° animé> ok  (applique)")
        apply = len(args) == 2
        anime_id = int(args[0])
        async with async_session() as db:
            anime, seasons = await _load(db, anime_id)
            if not anime:
                return await message.reply(f"Aucun animé n°{anime_id}.")
            if not anime.tmdb_id:
                return await message.reply("Cette fiche n'est pas liée à TMDB : utilise /nomsaison pour nommer à la main.")
            try:
                details = await tmdb.get_details(anime.tmdb_id, "tv", db)
            except Exception:  # noqa: BLE001
                logger.exception("nomauto: TMDB indisponible")
                return await message.reply("TMDB ne répond pas pour le moment. Réessaie plus tard, ou utilise /nomsaison.")
            tmdb_names = {
                s.get("season_number"): (s.get("name") or "").strip()
                for s in details.get("seasons") or []
                if s.get("season_number")
            }

            lines, changes, skipped = [], 0, []
            for s in seasons:
                m = _NUM_RE.match(s.api_season or "")
                if (s.kind or "") == "film" or (s.api_season or "").startswith("film") or not m:
                    skipped.append(_display(s))
                    continue
                proposed = tmdb_names.get(int(m.group(1)), "")
                if not proposed or _GENERIC_RE.match(proposed):
                    skipped.append(_display(s))
                    continue
                if s.custom_name:
                    lines.append(f"• {s.season_number}. garde « {s.custom_name} » (nom mis par toi)")
                    continue
                lines.append(f"• {s.season_number}. {s.label}  →  {proposed[:255]}")
                if apply:
                    s.custom_name = proposed[:255]
                changes += 1
            if apply and changes:
                await db.commit()
        if apply and changes:
            httpcache.clear()

        head = f"🏷 {anime.title} — noms TMDB " + ("appliqués" if apply else "proposés (aperçu)")
        if not changes and not lines:
            body = "Aucun nom utilisable chez TMDB pour ces saisons (noms génériques ou absents)."
        else:
            body = "\n".join(lines)
        foot = []
        if skipped:
            foot.append("Non traités (films, noms génériques ou inconnus) : " + ", ".join(skipped[:15]) + ". Nomme-les avec /nomsaison.")
        if not apply and changes:
            foot.append(f"Pour appliquer : /nomauto {anime_id} ok\nVérifie que chaque saga correspond bien à la saison TMDB du même numéro.")
        await message.reply("\n\n".join([head, body] + foot)[:4000])
