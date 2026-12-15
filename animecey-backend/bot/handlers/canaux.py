"""Canaux Telegram privés lus par l'API MagiStream (via ton compte MTProto).

  /canaux                         liste des canaux enregistrés
  /addcanal <lien|@nom|id>        enregistre un canal dont ton compte est membre (puis boutons : catégorie)
  /delcanal <n°>                  retire un canal (et ses fichiers indexés)
  /scancanaux [n°] [full]         scanne les fichiers (sans « full » : seulement les nouveaux)
  /apicanaux <n°>                 choisit, avec des boutons, les canaux qu'une API peut lire (et active la recherche)

Les canaux ne servent QUE à l'API : jamais au site ni à l'appli.
"""

from __future__ import annotations

import asyncio
import logging

from pyrogram import Client, filters
from pyrogram.types import CallbackQuery, InlineKeyboardButton, InlineKeyboardMarkup, Message
from sqlalchemy import delete, select

from bot.handlers.admin import is_admin
from database import async_session
from models_apikeys import ApiKey
from models_channels import ApiKeyChannel, ChannelSource
from services import channel_index, channel_relay, mtproto_user
from services.channel_search import CATEGORIES

logger = logging.getLogger(__name__)

_NO_USER = (
    "Le compte MTProto n'est pas connecté. Génère la session avec outils/3-session-mtproto.py, "
    "mets-la dans TELEGRAM_USER_SESSION (Koyeb) puis redéploie."
)


def _denied(message: Message) -> bool:
    return not message.from_user or not is_admin(message.from_user.id)


def _cat_keyboard(channel_id: int) -> InlineKeyboardMarkup:
    rows, row = [], []
    for key, label in CATEGORIES.items():
        row.append(InlineKeyboardButton(label, callback_data=f"chc:{channel_id}:{key}"))
        if len(row) == 2:
            rows.append(row)
            row = []
    if row:
        rows.append(row)
    return InlineKeyboardMarkup(rows)


async def _apicanaux_markup(key_id: int) -> tuple[str, InlineKeyboardMarkup] | None:
    async with async_session() as db:
        key = await db.get(ApiKey, key_id)
        if key is None:
            return None
        chans = (await db.execute(select(ChannelSource).order_by(ChannelSource.category, ChannelSource.id))).scalars().all()
        allowed = set((await db.execute(select(ApiKeyChannel.channel_id).where(ApiKeyChannel.api_key_id == key_id))).scalars().all())
    rows = [[InlineKeyboardButton(
        f"🔎 Recherche dans les canaux : {'✅ ACTIVÉE' if key.channel_search else '⛔ désactivée'}", callback_data=f"apc:{key_id}:t")]]
    for c in chans:
        mark = "✅" if c.id in allowed else "⬜"
        rows.append([InlineKeyboardButton(f"{mark} {c.title[:28]} · {CATEGORIES.get(c.category, c.category)}", callback_data=f"apc:{key_id}:c{c.id}")])
    rows.append([
        InlineKeyboardButton("Tout cocher", callback_data=f"apc:{key_id}:all"),
        InlineKeyboardButton("Tout décocher", callback_data=f"apc:{key_id}:none"),
    ])
    text = (
        f"🔑 API n°{key.id} · {key.name}\n\n"
        "Choisis les canaux que cette API peut lire. La recherche passe d'abord par le catalogue MagiStream, "
        "puis par les canaux cochés (dans l'ordre : films → kdrama → cartoon, ou animes mainstream → animes → animés film)."
        + ("" if chans else "\n\nAucun canal enregistré : ajoute-en avec /addcanal.")
    )
    return text, InlineKeyboardMarkup(rows)


def register(bot: Client):
    channel_relay.register_bot(bot)   # reçoit les fichiers copiés par le compte MTProto et les renvoie au destinataire

    @bot.on_message(filters.private & filters.command("canaux"))
    async def cmd_canaux(client: Client, message: Message):
        if _denied(message):
            return
        async with async_session() as db:
            chans = (await db.execute(select(ChannelSource).order_by(ChannelSource.category, ChannelSource.id))).scalars().all()
        if not chans:
            return await message.reply("Aucun canal enregistré.\nAjoute-en un avec : /addcanal <lien ou @nom ou id>")
        counts = await channel_index.file_counts()
        lines = [f"📡 Canaux ({len(chans)}) · compte MTProto : {'connecté ✅' if mtproto_user.client() else 'NON connecté ⛔'}", ""]
        for c in chans:
            scan = c.last_scan_at.strftime("%d/%m %H:%M") if c.last_scan_at else "jamais"
            lines.append(
                f"{'✅' if c.enabled else '⛔'} n°{c.id} · {c.title}\n"
                f"   {CATEGORIES.get(c.category, c.category)} · {counts.get(c.id, 0)} fichiers · dernier scan : {scan}"
            )
        lines += ["", "/scancanaux · /apicanaux <n° API> · /delcanal <n°>"]
        await message.reply("\n".join(lines)[:4000])

    @bot.on_message(filters.private & filters.command("addcanal"))
    async def cmd_addcanal(client: Client, message: Message):
        if _denied(message):
            return
        user = mtproto_user.client()
        if user is None:
            return await message.reply(_NO_USER)
        args = message.command[1:]
        if len(args) != 1:
            return await message.reply("Usage : /addcanal <lien, @nom ou id>\nTon compte doit être membre du canal.")
        ref: str | int = args[0].strip()
        if isinstance(ref, str) and ref.lstrip("-").isdigit():
            ref = int(ref)
        try:
            chat = await user.get_chat(ref)
        except Exception as exc:  # noqa: BLE001
            return await message.reply(f"❌ Canal introuvable avec ton compte ({type(exc).__name__}). Vérifie que tu en es membre.")
        async with async_session() as db:
            row = (await db.execute(select(ChannelSource).where(ChannelSource.tg_chat_id == chat.id))).scalar_one_or_none()
            if row is None:
                row = ChannelSource(tg_chat_id=chat.id, title=(chat.title or str(chat.id))[:200], username=getattr(chat, "username", None), category="autre")
                db.add(row)
            await db.commit()
            await db.refresh(row)
        channel_index.invalidate_cache()
        await message.reply(
            f"✅ Canal n°{row.id} enregistré : {row.title}\n\nQuelle catégorie ? (détermine l'ordre de recherche)",
            reply_markup=_cat_keyboard(row.id),
        )

    @bot.on_callback_query(filters.regex(r"^chc:\d+:\w+$"))
    async def cb_category(client: Client, cb: CallbackQuery):
        if not is_admin(cb.from_user.id):
            return await cb.answer("Accès non autorisé.", show_alert=True)
        _, cid, cat = cb.data.split(":")
        if cat not in CATEGORIES:
            return await cb.answer("Catégorie inconnue.", show_alert=True)
        async with async_session() as db:
            row = await db.get(ChannelSource, int(cid))
            if row is None:
                return await cb.answer("Canal introuvable.", show_alert=True)
            row.category = cat
            await db.commit()
            title = row.title
        await cb.edit_message_text(
            f"✅ « {title} » classé dans : {CATEGORIES[cat]}\n\nLance /scancanaux {cid} pour indexer ses fichiers, "
            "puis /apicanaux <n° API> pour l'autoriser à une API."
        )

    @bot.on_message(filters.private & filters.command("delcanal"))
    async def cmd_delcanal(client: Client, message: Message):
        if _denied(message):
            return
        args = message.command[1:]
        if len(args) != 1 or not args[0].isdigit():
            return await message.reply("Usage : /delcanal <n°>  (voir /canaux)")
        async with async_session() as db:
            row = await db.get(ChannelSource, int(args[0]))
            if row is None:
                return await message.reply(f"Aucun canal n°{args[0]}.")
            title = row.title
            await db.execute(delete(ChannelSource).where(ChannelSource.id == row.id))   # fichiers et droits suivent (CASCADE)
            await db.commit()
        channel_index.invalidate_cache()
        await message.reply(f"🗑 Canal « {title} » retiré (le canal Telegram, lui, n'est pas touché).")

    @bot.on_message(filters.private & filters.command("scancanaux"))
    async def cmd_scan(client: Client, message: Message):
        if _denied(message):
            return
        if mtproto_user.client() is None:
            return await message.reply(_NO_USER)
        args = [a.lower() for a in message.command[1:]]
        full = "full" in args
        ids_arg = [int(a) for a in args if a.isdigit()]
        async with async_session() as db:
            q = select(ChannelSource).where(ChannelSource.enabled.is_(True))
            if ids_arg:
                q = q.where(ChannelSource.id.in_(ids_arg))
            chans = (await db.execute(q.order_by(ChannelSource.id))).scalars().all()
        if not chans:
            return await message.reply("Aucun canal à scanner. Voir /canaux.")
        status = await message.reply(
            f"🔄 Scan de {len(chans)} canal(aux) ({'complet' if full else 'nouveaux messages seulement'})…\n"
            "Je te préviens quand c'est fini."
        )

        async def run():
            lines, last_text = [], ""
            for c in chans:
                async def progress(text: str, _c=c):
                    nonlocal last_text
                    if text != last_text:
                        last_text = text
                        try:
                            await status.edit_text(text)
                        except Exception:  # noqa: BLE001
                            pass
                try:
                    st = await channel_index.scan_channel(c.id, full=full, progress=progress)
                    lines.append(f"✅ {st['title']} : {st['files']} fichiers ({st['messages']} messages lus)")
                except Exception as exc:  # noqa: BLE001
                    logger.exception("scan du canal %s", c.id)
                    lines.append(f"❌ {c.title} : {exc}")
            await message.reply("📚 Scan terminé\n\n" + "\n".join(lines))

        asyncio.create_task(run())

    @bot.on_message(filters.private & filters.command("apicanaux"))
    async def cmd_apicanaux(client: Client, message: Message):
        if _denied(message):
            return
        args = message.command[1:]
        if len(args) != 1 or not args[0].isdigit():
            return await message.reply("Usage : /apicanaux <n° de l'API>  (voir /apis)")
        res = await _apicanaux_markup(int(args[0]))
        if res is None:
            return await message.reply(f"Aucune API n°{args[0]}. Voir /apis.")
        text, markup = res
        await message.reply(text, reply_markup=markup)

    @bot.on_callback_query(filters.regex(r"^apc:\d+:(t|all|none|c\d+)$"))
    async def cb_apicanaux(client: Client, cb: CallbackQuery):
        if not is_admin(cb.from_user.id):
            return await cb.answer("Accès non autorisé.", show_alert=True)
        _, kid, action = cb.data.split(":")
        key_id = int(kid)
        async with async_session() as db:
            key = await db.get(ApiKey, key_id)
            if key is None:
                return await cb.answer("API introuvable.", show_alert=True)
            if action == "t":
                key.channel_search = not key.channel_search
            elif action == "all":
                ids = (await db.execute(select(ChannelSource.id))).scalars().all()
                have = set((await db.execute(select(ApiKeyChannel.channel_id).where(ApiKeyChannel.api_key_id == key_id))).scalars().all())
                for i in ids:
                    if i not in have:
                        db.add(ApiKeyChannel(api_key_id=key_id, channel_id=i))
            elif action == "none":
                await db.execute(delete(ApiKeyChannel).where(ApiKeyChannel.api_key_id == key_id))
            else:
                cid = int(action[1:])
                existing = await db.get(ApiKeyChannel, (key_id, cid))
                if existing:
                    await db.delete(existing)
                elif await db.get(ChannelSource, cid) is not None:
                    db.add(ApiKeyChannel(api_key_id=key_id, channel_id=cid))
            await db.commit()
        res = await _apicanaux_markup(key_id)
        if res:
            text, markup = res
            try:
                await cb.edit_message_text(text, reply_markup=markup)
            except Exception:  # noqa: BLE001 — « message non modifié » si rien n'a changé
                pass
        await cb.answer()
