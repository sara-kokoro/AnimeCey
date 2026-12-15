"""/newapi, /apis, /apilien, /apidel : créer et gérer les API privées MagiStream depuis le bot.

  /newapi <nom> [lien serveur] [limite par minute]
  /apis
  /apilien <n°> <nouveau lien>
  /apifichiers <n°> on|off
  /apicanaux <n°>        (recherche dans les canaux Telegram : boutons, voir bot/handlers/canaux.py)
  /apidel <n°>

Chaque API (clé) est connectée à un lien serveur dès sa création ; le lien peut être changé ensuite.
La clé en clair n'est montrée qu'une seule fois, à la création.
"""

from __future__ import annotations

import logging

from pyrogram import Client, filters
from pyrogram.types import Message
from sqlalchemy import select

from bot.handlers.admin import is_admin
from config import settings
from database import async_session
from models_apikeys import ApiKey
from services.apikeys import base_url, generate_key, normalize_server_url

logger = logging.getLogger(__name__)

USAGE_NEW = (
    "Usage : /newapi <nom> [lien serveur] [limite par minute]\n"
    "Ex. : /newapi Jean https://mon-serveur.koyeb.app 120\n"
    "Sans lien, le lien par défaut est utilisé. Limite par défaut : 60 requêtes par minute."
)


def _denied(message: Message) -> bool:
    return not message.from_user or not is_admin(message.from_user.id)


def register(bot: Client):

    @bot.on_message(filters.private & filters.command("newapi"))
    async def cmd_newapi(client: Client, message: Message):
        if _denied(message):
            return await message.reply("Accès non autorisé.")
        args = message.command[1:]
        link = next((a for a in args if a.lower().startswith(("http://", "https://"))), None)
        limit_s = next((a for a in args if a.isdigit()), None)
        name = " ".join(a for a in args if a != link and a != limit_s).strip()
        if not name:
            return await message.reply(USAGE_NEW)
        limit = int(limit_s) if limit_s else 60
        if not 1 <= limit <= 6000:
            return await message.reply("La limite doit être entre 1 et 6000 requêtes par minute.")
        try:
            server_url = normalize_server_url(link or settings.API_PUBLIC_URL)
        except ValueError as exc:
            return await message.reply(f"❌ {exc}")

        raw, prefix, digest = generate_key()
        async with async_session() as db:
            row = ApiKey(name=name[:120], prefix=prefix, key_hash=digest, server_url=server_url, rate_limit_per_min=limit)
            db.add(row)
            await db.commit()
            await db.refresh(row)
        await message.reply(
            f"✅ API n°{row.id} créée : {row.name}\n\n"
            f"🔑 Clé (affichée une seule fois, copie-la maintenant) :\n{raw}\n\n"
            f"🌐 Lien serveur : {server_url}\n"
            f"📍 Adresse de l'API : {base_url(server_url)}\n"
            f"⏱ Limite : {limit} requêtes par minute\n\n"
            "Envoie la clé et le fichier API-MAGISTREAM.md à la personne. "
            f"Pour changer le lien plus tard : /apilien {row.id} <nouveau lien>"
        )

    @bot.on_message(filters.private & filters.command("apis"))
    async def cmd_apis(client: Client, message: Message):
        if _denied(message):
            return await message.reply("Accès non autorisé.")
        async with async_session() as db:
            rows = (await db.execute(select(ApiKey).order_by(ApiKey.id))).scalars().all()
        if not rows:
            return await message.reply("Aucune API pour l'instant. Crée-en une avec /newapi <nom>.")
        lines = [f"🔑 APIs MagiStream ({len(rows)})", ""]
        for r in rows:
            state = "✅" if r.is_active else "⛔ révoquée"
            used = r.last_used_at.strftime("%d/%m %H:%M") if r.last_used_at else "jamais"
            lines.append(
                f"{state} n°{r.id} · {r.name}\n"
                f"   clé {r.prefix}… · {r.rate_limit_per_min}/min · utilisée : {used}\n"
                f"   lien : {r.server_url or '—'} · envoi de fichiers : {'oui' if r.can_deliver else 'non'} · canaux : {'oui' if r.channel_search else 'non'}"
            )
        text = "\n".join(lines)
        for i in range(0, len(text), 3800):
            await message.reply(text[i : i + 3800])

    @bot.on_message(filters.private & filters.command("apilien"))
    async def cmd_apilien(client: Client, message: Message):
        if _denied(message):
            return await message.reply("Accès non autorisé.")
        args = message.command[1:]
        if len(args) != 2 or not args[0].isdigit():
            return await message.reply("Usage : /apilien <n°> <nouveau lien serveur>\nEx. : /apilien 3 https://nouveau-serveur.koyeb.app")
        try:
            server_url = normalize_server_url(args[1])
        except ValueError as exc:
            return await message.reply(f"❌ {exc}")
        async with async_session() as db:
            row = await db.get(ApiKey, int(args[0]))
            if not row:
                return await message.reply(f"Aucune API n°{args[0]}. Voir /apis.")
            row.server_url = server_url
            await db.commit()
        await message.reply(f"✅ Lien de l'API n°{args[0]} changé.\n📍 Nouvelle adresse : {base_url(server_url)}\nLa clé reste la même.")

    @bot.on_message(filters.private & filters.command("apifichiers"))
    async def cmd_apifichiers(client: Client, message: Message):
        if _denied(message):
            return await message.reply("Accès non autorisé.")
        args = message.command[1:]
        if len(args) != 2 or not args[0].isdigit() or args[1].lower() not in ("on", "off"):
            return await message.reply(
                "Usage : /apifichiers <n°> on|off\n"
                "Autorise (on) ou interdit (off) à cette API d'envoyer des fichiers dans Telegram. "
                "Seuls les fichiers hébergés par MagiStream (servcey1) sont envoyables, jamais les sources externes."
            )
        on = args[1].lower() == "on"
        async with async_session() as db:
            row = await db.get(ApiKey, int(args[0]))
            if not row:
                return await message.reply(f"Aucune API n°{args[0]}. Voir /apis.")
            row.can_deliver = on
            await db.commit()
        await message.reply(f"{'📦 Envoi de fichiers AUTORISÉ' if on else '⛔ Envoi de fichiers interdit'} pour l'API n°{args[0]}.")

    @bot.on_message(filters.private & filters.command("apidel"))
    async def cmd_apidel(client: Client, message: Message):
        if _denied(message):
            return await message.reply("Accès non autorisé.")
        args = message.command[1:]
        if len(args) != 1 or not args[0].isdigit():
            return await message.reply("Usage : /apidel <n°>  (voir /apis)")
        async with async_session() as db:
            row = await db.get(ApiKey, int(args[0]))
            if not row:
                return await message.reply(f"Aucune API n°{args[0]}.")
            row.is_active = False
            await db.commit()
        await message.reply(f"⛔ API n°{args[0]} révoquée : sa clé ne fonctionne plus.")
