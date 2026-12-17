"""Les demandes de titres (recherches sans résultat, fiches TMDB demandées sur le site, appli et API).

Chaque demande est une « carte » : affiche, infos clés, personnes à contacter et boutons
(➕ Créer le contenu · 🎯 Envoyer les épisodes · ✅ Approuver · 🚫 Refuser).

  /demandes                       la liste des demandes en attente (touche un numéro pour ouvrir sa carte)
  /demande <n°>                   la carte d'une demande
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
import html
import logging
import re

from pyrogram import Client, enums, filters
from pyrogram.errors import MessageNotModified
from pyrogram.types import CallbackQuery, InlineKeyboardButton, InlineKeyboardMarkup, Message
from sqlalchemy import select

from bot.handlers.admin import is_admin, split_message
from bot.handlers.quick_upload import fix_target
from database import async_session
from models import Anime, AnimeType
from models_requests import MissingRequest
from services import media_requests, tg_http
from services.media_requests import POSTER_BIG, _esc

logger = logging.getLogger(__name__)
HTML = enums.ParseMode.HTML

_REVOKE = {"revoque", "revoquer", "révoque", "révoquer", "refuse", "refuser"}
_REVOKE_SILENT = {"revoque!", "revoquer!", "révoque!", "révoquer!", "refuse!", "refuser!"}
USAGE = (
    "Usage :\n"
    "• /demandefait 12 15 18-20 → approuve (et prévient les personnes en attente)\n"
    "• /demandefait revoque 12 15 → révoque (refus, les personnes sont prévenues)\n"
    "• /demandefait revoque! 12 15 → révoque sans prévenir\n"
    "Les numéros sont dans /demandes."
)


def _denied(message: Message) -> bool:
    return not message.from_user or not is_admin(message.from_user.id)


def _markup(kb: dict) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [[InlineKeyboardButton(b["text"], callback_data=b["callback_data"]) for b in row] for row in kb["inline_keyboard"]]
    )


async def _send_html(chat_id: int, text: str) -> None:
    """Message HTML ; si Telegram refuse le HTML, la même chose en texte simple."""
    if await tg_http.send(chat_id, text) is None:
        plain = html.unescape(re.sub(r"<[^>]+>", "", text))
        await tg_http.call("sendMessage", {"chat_id": chat_id, "text": plain[:4000]})


async def _send_card(chat_id: int, db, row: MissingRequest) -> None:
    text, kb = await media_requests.build_card(db, row)
    if row.poster_path and await tg_http.send_photo(chat_id, f"{POSTER_BIG}{row.poster_path}", text, keyboard=kb):
        return
    await tg_http.send(chat_id, text, keyboard=kb)


async def _refresh(query: CallbackQuery, db, row: MissingRequest, confirm: str | None = None) -> None:
    """Met à jour la carte sur place (légende si elle a une affiche, sinon le texte)."""
    await db.refresh(row)
    text, kb = await media_requests.build_card(db, row, confirm)
    try:
        if query.message.photo:
            await query.message.edit_caption(text, parse_mode=HTML, reply_markup=_markup(kb))
        else:
            await query.message.edit_text(text, parse_mode=HTML, reply_markup=_markup(kb))
    except MessageNotModified:
        pass


def _kind_icon(row: MissingRequest) -> str:
    return media_requests.kind_label(row)[0]


def register(bot: Client):

    # ───────────── La liste ─────────────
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
            return await message.reply("🎉 Aucune demande en attente.")
        lines = [f"🔎 <b>Demandes en attente</b> · {len(rows)}", ""]
        for r in rows:
            year = f" ({r.year})" if r.year else ""
            who = f"👥 {r.count}" if r.tmdb_id else f"🔎 ×{r.count}"
            lines.append(f"{_kind_icon(r)} <b>{_esc(r.query)}</b>{year}\n      n°{r.id} · {who} · {r.last_at:%d/%m}")
        lines += ["", "👇 Touche un numéro pour ouvrir la demande"]
        buttons = [InlineKeyboardButton(f"n°{r.id}", callback_data=f"rq:open:{r.id}") for r in rows]
        await message.reply(
            "\n".join(lines)[:4000],
            parse_mode=HTML,
            reply_markup=InlineKeyboardMarkup([buttons[i : i + 5] for i in range(0, len(buttons), 5)]),
        )

    @bot.on_message(filters.private & filters.command("demande"))
    async def cmd_demande(client: Client, message: Message):
        if _denied(message):
            return
        arg = (message.command[1] if len(message.command) > 1 else "").lstrip("n°#")
        if not arg.isdigit():
            return await message.reply("Usage : /demande <n°>   (les numéros sont dans /demandes)")
        async with async_session() as db:
            row = await db.get(MissingRequest, int(arg))
            if not row:
                return await message.reply(f"Demande n°{arg} introuvable.")
            await _send_card(message.chat.id, db, row)

    # ───────────── Les boutons de la carte ─────────────
    @bot.on_callback_query(filters.regex(r"^rq:"))
    async def cb_request(client: Client, query: CallbackQuery):
        if not is_admin(query.from_user.id):
            return await query.answer("Accès non autorisé.", show_alert=True)
        try:
            _, action, sid = query.data.split(":")
            rid = int(sid)
        except ValueError:
            return await query.answer()
        chat_id, uid = query.message.chat.id, query.from_user.id
        answered = False

        async def answer(text: str | None = None, show_alert: bool = False):
            """Une seule réponse par clic : Telegram refuse la seconde."""
            nonlocal answered
            if answered:
                return
            answered = True
            try:
                await query.answer(text, show_alert=show_alert)
            except Exception:  # noqa: BLE001
                pass

        async with async_session() as db:
            row = await db.get(MissingRequest, rid)
            if not row:
                return await answer("Demande introuvable.", show_alert=True)

            if action == "open":  # depuis la liste : une nouvelle carte, la liste reste en place
                await answer()
                return await _send_card(chat_id, db, row)

            if action == "card":
                await answer("Actualisé ✅")
                return await _refresh(query, db, row)

            if action == "contacts":
                tg, mails = await media_requests.contacts(db, rid, only_waiting=row.status == "open")
                lines = [f"👥 <b>Contacts · {_esc(row.query)}</b> · n°{rid}"]
                if tg:
                    lines += ["", f"✈️ <b>Telegram</b> · {len(tg)}"] + [f"   {_esc(x)}" for x in tg]
                if mails:
                    lines += ["", f"📧 <b>E-mail</b> · {len(mails)}"] + [f"   <code>{_esc(x)}</code>" for x in mails]
                if not (tg or mails):
                    lines += ["", "Personne à prévenir."]
                await answer()
                for part in split_message("\n".join(lines)):
                    await _send_html(chat_id, part)
                return

            if action == "create":
                if not row.tmdb_id or row.media_type not in ("movie", "tv"):
                    return await answer("Cette demande n'a pas de fiche TMDB : utilise /ajouter <titre>.", show_alert=True)
                await answer("Création de la fiche…")
                from bot.handlers.ajouter import _create  # même création que /ajouter tv:123 ou movie:123

                # Le type vient de TMDB : animation japonaise = « anime » (/anime), le reste = film ou série « live » (/movie)
                category = "anime" if media_requests.is_anime(row) else "live"
                try:
                    await _create(row.media_type, row.tmdb_id, category)
                except ValueError as exc:
                    if "Déjà ajouté" not in str(exc):
                        return await _send_html(chat_id, f"❌ {_esc(str(exc))}")
                except Exception as exc:  # noqa: BLE001
                    logger.exception("création de fiche depuis une demande en échec")
                    return await _send_html(chat_id, f"❌ Erreur : {_esc(str(exc))}")
                await _refresh(query, db, row)
                action = "target"  # la fiche existe : on fixe tout de suite la cible d'envoi

            if action == "target":
                anime = (await db.execute(select(Anime).where(Anime.tmdb_id == row.tmdb_id))).scalars().first()
                if not anime:
                    return await answer("Crée d'abord le contenu.", show_alert=True)
                is_film = anime.type == AnimeType.film
                cmd = media_requests.command_for(row)  # « anime » ou « movie » : deux commandes différentes
                fix_target(uid, anime.id, movie_cmd=(cmd == "movie"), is_film=is_film)
                await answer("Cible fixée ✅")
                what = "la vidéo" if is_film else "tes épisodes"
                await _send_html(
                    chat_id,
                    f"🎯 <b>{_esc(anime.title)}</b> · <b>fiche n°{anime.id}</b>\n\n"
                    f"Envoie maintenant {what} (fichiers ou transferts) : ils seront rangés dans cette fiche pendant 3 h.\n"
                    f"Langue forcée : <code>/{cmd} {anime.id} VF</code>  (ou VOSTFR)\n\n"
                    f"Quand c'est terminé, reviens sur la carte de la demande et touche ✅ Approuver.",
                )
                return

            if action in ("ok", "no"):
                if action == "ok" and row.tmdb_id:
                    exists = (await db.execute(select(Anime.id).where(Anime.tmdb_id == row.tmdb_id))).first()
                    if not exists:
                        await answer()
                        return await _refresh(query, db, row, confirm="ok")
                if action == "no":
                    await answer()
                    return await _refresh(query, db, row, confirm="no")
                action = "okf"

            if action in ("okf", "nof"):
                available = action == "okf"
                row.status = "done" if available else "refused"
                await db.commit()
                await answer("Je préviens les personnes…")
                await _refresh(query, db, row)
                asyncio.create_task(_deliver_and_report(chat_id, [rid], available))
                return

            if action == "reopen":
                row.status = "open"
                await db.commit()
                await answer("Demande rouverte")
                return await _refresh(query, db, row)

        await answer()

    # ───────────── Approuver / révoquer en lot ─────────────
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
                done.append(row)
        n = len(done)
        title = (f"🚫 <b>{n} demande{'s' if n > 1 else ''} révoquée{'s' if n > 1 else ''}</b>" if revoke
                 else f"✅ <b>{n} demande{'s' if n > 1 else ''} approuvée{'s' if n > 1 else ''}</b>")
        out = [title] + [f"   • n°{r.id} {_esc(r.query)}" for r in done]
        if missing:
            out += ["", "❓ Introuvable : " + ", ".join(f"n°{m}" for m in missing)]
        if done and not silent:
            out += ["", "⏳ Je préviens les personnes en attente, compte rendu dans un instant…"]
        await message.reply("\n".join(out), parse_mode=HTML)
        if done and not silent:
            asyncio.create_task(_deliver_and_report(message.chat.id, [r.id for r in done], available=not revoke))


async def _deliver_and_report(chat_id: int, ids: list[int], available: bool) -> None:
    """Envoie les messages Telegram (un par un, avec une pause) puis renvoie un compte rendu par demande."""
    try:
        async with async_session() as db:
            for rid in ids:
                row = await db.get(MissingRequest, rid)
                if not row:
                    continue
                res = await media_requests.deliver(db, row, available=available)
                await _send_html(chat_id, media_requests.report_text(row, res, available))
    except Exception:  # noqa: BLE001
        logger.exception("envoi des notifications de demandes impossible")
        await _send_html(chat_id, "⚠️ Une erreur est survenue pendant l'envoi. Regarde les journaux du serveur.")
