"""Gestion des plans MagiStream depuis le bot : /plans, /pendingplans, /approveplan."""
from __future__ import annotations
from datetime import datetime, timedelta, timezone
from pyrogram import Client, filters
from pyrogram.types import Message
from sqlalchemy import select
from bot.handlers.admin import is_admin
from database import async_session
from models import User
from models_payments import PlanOrder
from services.plan_codes import issue_code

SITE = "https://magi-stream.online"

def register(bot: Client):
    @bot.on_message(filters.private & filters.command("plans"))
    async def cmd_plans(client: Client, message: Message):
        await message.reply(
            "✨ MAGISTREAM — NOS PLANS\n\n"
            "PRO : 600 F/mois · 1 €/mois · 1 $/mois\n"
            "MAGE : 1 200 F/mois · 2 €/mois · 2 $/mois\n\n"
            "Durées : 1 mois, 3 mois ou 1 an (17 % de réduction sur les durées longues).\n"
            f"Choisis ton plan et règle ton abonnement ici : {SITE}/plans"
        )

    @bot.on_message(filters.private & filters.command("pendingplans"))
    async def cmd_pending(client: Client, message: Message):
        if not message.from_user or not is_admin(message.from_user.id): return await message.reply("Accès non autorisé.")
        async with async_session() as db:
            rows=(await db.execute(select(PlanOrder).where(PlanOrder.status=="pending",PlanOrder.method.in_(["paypal","crypto"])).order_by(PlanOrder.created_at))).scalars().all()
        if not rows: return await message.reply("Aucun paiement manuel en attente.")
        for o in rows[:30]:
            await message.reply(f"{o.reference}\nUser ID: {o.user_id}\nPlan: {o.plan} · {o.months} mois\nMontant: {o.amount} {o.currency}\nMéthode: {o.method}\nInfos: {o.manual_details or {}}\nValider : /approveplan {o.reference}")

    @bot.on_message(filters.private & filters.command("approveplan"))
    async def cmd_approve(client: Client, message: Message):
        if not message.from_user or not is_admin(message.from_user.id): return await message.reply("Accès non autorisé.")
        if len(message.command)<2: return await message.reply("Usage : /approveplan MAGI-XXXXXXXXXX")
        ref=message.command[1].upper()
        async with async_session() as db:
            o=(await db.execute(select(PlanOrder).where(PlanOrder.reference==ref))).scalar_one_or_none()
            if not o or o.method not in ("paypal","crypto") or o.status!="pending": return await message.reply("Commande manuelle introuvable ou déjà traitée.")
            code=await issue_code(db,o.plan,o.months,o.id)
            o.status="code_issued"
            await db.commit()
            plan=o.plan; months=o.months; username=str(o.user_id)
        await message.reply(f"🎟 Code créé pour la commande {ref}\nPlan : {plan.upper()} · {months} mois\nCode à transmettre au client :\n\n{code.code}\n\nLe client doit le saisir dans MagiStream → J'ai un code.")


    @bot.on_message(filters.private & filters.command("newplancode"))
    async def cmd_new_code(client: Client, message: Message):
        if not message.from_user or not is_admin(message.from_user.id): return await message.reply("Accès non autorisé.")
        if len(message.command)!=3 or message.command[1] not in ("pro","mage") or not message.command[2].isdigit() or int(message.command[2]) not in (1,3,12):
            return await message.reply("Usage : /newplancode <pro|mage> <1|3|12>")
        async with async_session() as db:
            code=await issue_code(db,message.command[1],int(message.command[2])); await db.commit()
        await message.reply(f"🎟 Code {message.command[1].upper()} · {message.command[2]} mois\n\n{code.code}\n\nÀ transmettre au client. Utilisation unique.")

    @bot.on_message(filters.private & filters.command("grantplan"))
    async def cmd_grant(client: Client, message: Message):
        if not message.from_user or not is_admin(message.from_user.id): return await message.reply("Accès non autorisé.")
        if len(message.command)!=4 or not message.command[1].isdigit() or message.command[2] not in ("pro","mage") or not message.command[3].isdigit() or int(message.command[3]) not in (1,3,12):
            return await message.reply("Usage : /grantplan <user_id> <pro|mage> <1|3|12 mois>")
        async with async_session() as db:
            u=await db.get(User,int(message.command[1]))
            if not u: return await message.reply("Utilisateur introuvable.")
            now=datetime.now(timezone.utc); exp=u.plan_expires_at
            if exp and exp.tzinfo is None: exp=exp.replace(tzinfo=timezone.utc)
            start=exp if u.plan in ("pro","mage") and exp and exp>now else now
            u.plan=message.command[2]; u.plan_expires_at=start+timedelta(days=30*int(message.command[3])); await db.commit()
        await message.reply(f"✅ Plan {message.command[2].upper()} accordé à l'utilisateur {message.command[1]}.")
