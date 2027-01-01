"""Plans de l'App (Pro / Mage) : codes d'activation, commandes à valider, plan donné à la main.

  /code <pro|mage> <1|3|12> [nombre]   crée des codes d'activation à usage unique (jusqu'à 50)
  /codes                               les derniers codes : disponibles ou utilisés
  /commandes                           les commandes en attente (touche un numéro pour ouvrir la carte)
  /planvalider <réf>                   active la commande : paiement reçu (PayPal, crypto, Mobile Money manuel)
  /plan <email|n°> <pro|mage|free> [mois]   donne un plan à la main (0 mois = sans fin ; free = remet en Gratuit)

Chaque nouvelle commande arrive aussi sous forme de carte avec les boutons « activer » et « annuler ».
"""
from __future__ import annotations

import html
import logging

from pyrogram import Client, enums, filters
from pyrogram.types import CallbackQuery, InlineKeyboardButton, InlineKeyboardMarkup, Message
from sqlalchemy import select

from bot.handlers.admin import is_admin
from database import async_session
from models import User
from models_app import PlanCode, PlanOrder
from services import plan_orders, plans

logger = logging.getLogger(__name__)
HTML = enums.ParseMode.HTML
USAGE = (
    "Usage :\n"
    "• /code pro 3 → un code Pro de 3 mois\n"
    "• /code mage 12 10 → 10 codes Mage d'un an\n"
    "• /codes → derniers codes · /commandes → commandes en attente\n"
    "• /planvalider MG4K7Q2M → active une commande\n"
    "• /plan email@x.com mage 1 → donne 1 mois de Mage (0 = sans fin, free = Gratuit)"
)


def _denied(m: Message) -> bool:
    return not m.from_user or not is_admin(m.from_user.id)


def _date(d) -> str:
    return d.strftime("%d/%m/%Y") if d else "sans fin"


def _plan_line(u: User) -> str:
    p = plans.user_plan(u)
    return f"{plans.NAMES[p]}" + (f" jusqu'au {_date(u.plan_expires_at)}" if p != "free" else "")


def _markup(kb: dict) -> InlineKeyboardMarkup | None:
    rows = [[InlineKeyboardButton(b["text"], callback_data=b["callback_data"]) for b in r] for r in kb["inline_keyboard"]]
    return InlineKeyboardMarkup(rows) if rows else None


def register(bot: Client):

    @bot.on_message(filters.private & filters.command("code"))
    async def cmd_code(client: Client, message: Message):
        if _denied(message):
            return
        a = message.command[1:]
        if len(a) < 2 or a[0].lower() not in plans.PAID or not a[1].isdigit() or int(a[1]) not in plans.MONTHS:
            return await message.reply(USAGE)
        count = min(50, max(1, int(a[2]))) if len(a) > 2 and a[2].isdigit() else 1
        plan, months = a[0].lower(), int(a[1])
        async with async_session() as db:
            codes = []
            for _ in range(count):
                c = plans.new_code()
                db.add(PlanCode(code=c, plan=plan, months=months))
                codes.append(plans.pretty_code(c))
            await db.commit()
        lines = [f"🎟 <b>{count} code{'s' if count > 1 else ''} {plans.NAMES[plan]} · {months} mois</b>", ""]
        lines += [f"<code>{c}</code>" for c in codes]
        lines += ["", "Donne-le à la personne : elle le tape dans l'App (Compte → J'ai un code). Chaque code ne marche qu'une fois."]
        await message.reply("\n".join(lines)[:4000], parse_mode=HTML)

    @bot.on_message(filters.private & filters.command("codes"))
    async def cmd_codes(client: Client, message: Message):
        if _denied(message):
            return
        async with async_session() as db:
            rows = (await db.execute(select(PlanCode).order_by(PlanCode.id.desc()).limit(20))).scalars().all()
        if not rows:
            return await message.reply("Aucun code pour l'instant. Crée-en avec /code pro 3")
        lines = ["🎟 <b>Derniers codes</b>", ""]
        for c in rows:
            state = f"✅ utilisé {_date(c.used_at)}" if c.used_by else "⏳ disponible"
            lines.append(f"<code>{plans.pretty_code(c.code)}</code> · {plans.NAMES[c.plan]} {c.months} mois · {state}")
        await message.reply("\n".join(lines)[:4000], parse_mode=HTML)

    @bot.on_message(filters.private & filters.command("commandes"))
    async def cmd_orders(client: Client, message: Message):
        if _denied(message):
            return
        async with async_session() as db:
            rows = (await db.execute(select(PlanOrder).where(PlanOrder.status == "pending").order_by(PlanOrder.id.desc()).limit(20))).scalars().all()
        if not rows:
            return await message.reply("🎉 Aucune commande en attente.")
        lines = [f"🛒 <b>Commandes en attente</b> · {len(rows)}", ""]
        for o in rows:
            lines.append(f"<b>{o.ref}</b> · {plans.NAMES[o.plan]} {o.months} mois · {o.amount:g} {o.currency} · {o.method} · {o.created_at:%d/%m %H:%M}")
        btns = [InlineKeyboardButton(o.ref, callback_data=f"pl:card:{o.ref}") for o in rows]
        await message.reply("\n".join(lines), parse_mode=HTML, reply_markup=InlineKeyboardMarkup([btns[i : i + 2] for i in range(0, len(btns), 2)]))

    @bot.on_message(filters.private & filters.command("planvalider"))
    async def cmd_validate(client: Client, message: Message):
        if _denied(message):
            return
        if len(message.command) < 2:
            return await message.reply(USAGE)
        async with async_session() as db:
            order, user, res = await plan_orders.settle(db, message.command[1], paid=True)
            if res == "inconnue":
                return await message.reply("Commande introuvable.")
            await message.reply(
                (f"✅ Commande <b>{order.ref}</b> activée.\n👤 {html.escape(user.username)} : <b>{_plan_line(user)}</b>" if res == "ok"
                 else f"ℹ️ Commande {order.ref} déjà traitée ({order.status})."),
                parse_mode=HTML,
            )

    @bot.on_message(filters.private & filters.command("plan"))
    async def cmd_plan(client: Client, message: Message):
        if _denied(message):
            return
        a = message.command[1:]
        if len(a) < 2 or a[1].lower() not in plans.PLANS:
            return await message.reply(USAGE)
        who, plan = a[0], a[1].lower()
        months = int(a[2]) if len(a) > 2 and a[2].isdigit() else 1
        async with async_session() as db:
            q = select(User).where(User.id == int(who)) if who.isdigit() else select(User).where(User.email == who.lower())
            user = (await db.execute(q)).scalar_one_or_none()
            if not user:
                return await message.reply("Compte introuvable (e-mail ou numéro).")
            if plan == "free":
                user.plan, user.plan_expires_at = "free", None
                await db.commit()
            elif months == 0:
                user.plan, user.plan_expires_at = plan, None
                await db.commit()
            else:
                try:
                    await plan_orders.grant(db, user, plan, months)
                except plans.LifetimePlan:
                    return await message.reply("Ce compte a déjà un plan sans fin. Utilise « /plan <compte> free » avant, si besoin.")
            await message.reply(f"✅ {html.escape(user.username)} : <b>{_plan_line(user)}</b>", parse_mode=HTML)

    @bot.on_callback_query(filters.regex(r"^pl:"))
    async def cb_plan(client: Client, query: CallbackQuery):
        if not is_admin(query.from_user.id):
            return await query.answer("Accès non autorisé.", show_alert=True)
        try:
            _, action, ref = query.data.split(":")
        except ValueError:
            return await query.answer()
        async with async_session() as db:
            order = (await db.execute(select(PlanOrder).where(PlanOrder.ref == ref))).scalar_one_or_none()
            if order is None:
                return await query.answer("Commande introuvable.", show_alert=True)
            if action in ("ok", "no"):
                order, user, res = await plan_orders.settle(db, ref, paid=action == "ok")
                await query.answer("Plan activé ✅" if action == "ok" and res == "ok" else "Commande mise à jour" if res == "ok" else "Déjà traitée")
            else:
                user = await db.get(User, order.user_id)
                await query.answer()
            text, kb = plan_orders.order_card(order, user)
            if action == "card":
                from services import tg_http

                return await tg_http.send(query.message.chat.id, text, keyboard=kb)
            if action == "ok" and user:
                text += f"\n\n✅ <b>{html.escape(user.username)} : {_plan_line(user)}</b>"
            try:
                await query.message.edit_text(text, parse_mode=HTML, reply_markup=_markup(kb))
            except Exception:  # noqa: BLE001 — message identique ou trop ancien
                pass
