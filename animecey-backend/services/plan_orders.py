"""Commandes et activation des plans : utilisé par l'API (checkout, webhook, codes) et par le bot (/planvalider, /code)."""
from __future__ import annotations

import html
import logging
from datetime import datetime, timezone
from urllib.parse import quote

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from models import User
from models_app import PlanCode, PlanOrder
from services import moneyfusion, pay_catalog, plans, saspay, tg_http

logger = logging.getLogger(__name__)


class _Safe(dict):
    def __missing__(self, key):  # {variable inconnue} reste vide plutôt que de planter
        return ""


def pay_url(order: PlanOrder, user: User) -> str | None:
    """Où envoyer la personne payer. None = la commande attend la validation de l'admin (paiement manuel)."""
    if order.method == "paypal":
        if not settings.PAYPAL_ME:
            return None
        amount = f"{order.amount:g}" if order.amount == int(order.amount) else f"{order.amount:.2f}"
        return f"https://www.paypal.com/paypalme/{quote(settings.PAYPAL_ME)}/{amount}{order.currency}"
    template = settings.PLAN_PAY_URL_TEMPLATE
    if not template:
        return None
    values = {
        "ref": order.ref,
        "amount": f"{order.amount:g}" if order.amount == int(order.amount) else f"{order.amount:.2f}",
        "currency": order.currency,
        "phone": order.phone or "",
        "plan": order.plan,
        "months": order.months,
        "email": user.email,
        "user_id": user.id,
    }
    try:
        return template.format_map(_Safe({k: quote(str(v), safe="") for k, v in values.items()}))
    except (ValueError, IndexError):
        logger.warning("PLAN_PAY_URL_TEMPLATE invalide : %s", template)
        return None


async def grant(db: AsyncSession, user: User, plan: str, months: int) -> User:
    """Ajoute `months` mois de `plan` au compte (voir plans.apply_time)."""
    new_plan, expires = plans.apply_time(user.plan, user.plan_expires_at, plan, plans.months_to_days(months))
    user.plan, user.plan_expires_at = new_plan, expires
    await db.commit()
    await db.refresh(user)
    return user


def order_card(order: PlanOrder, user: User) -> tuple[str, dict]:
    """La carte de commande envoyée aux admins : infos + boutons Valider / Annuler."""
    unit = {"XOF": "F", "EUR": "€", "USD": "$"}.get(order.currency, order.currency)
    amount = f"{order.amount:,.0f}".replace(",", " ") if order.currency == "XOF" else f"{order.amount:.2f}"
    method_name = {"mobile_money": "Mobile Money", "paypal": "PayPal", "crypto": "Crypto"}.get(order.method, order.method)
    status = {"pending": "⏳ En attente de paiement", "paid": "✅ Payée et activée", "cancelled": "🚫 Annulée"}[order.status]
    lines = [
        f"🛒 <b>Commande {html.escape(order.ref)}</b> · {status}",
        "",
        f"💎 <b>{plans.NAMES[order.plan]}</b> · {order.months} mois",
        f"💰 <b>{amount} {unit}</b> · {method_name}"
        + (f" · {html.escape(pay_catalog.OPERATORS.get(order.operator or '', order.operator or ''))}" if order.operator else "")
        + (f" · <i>{html.escape(order.provider)}</i>" if order.provider else ""),
        f"👤 {html.escape(user.username)} · <code>{html.escape(user.email)}</code>",
    ]
    if order.phone:
        lines.append(f"📱 <code>{html.escape(order.phone)}</code>")
    if order.country:
        lines.append(f"🌍 {html.escape(order.country)}")
    if order.method == "paypal" and order.status == "pending":
        lines.append("\n<i>PayPal manuel : la personne t'écrit avec sa capture. Vérifie le paiement, puis touche « activer » (ou /code).</i>")
    if order.method == "crypto" and order.status == "pending":
        lines.append("\n<i>Crypto manuel : elle t'écrit, envoie-lui l'adresse du réseau choisi, puis touche « activer » à la réception.</i>")
    if order.provider == "manual" and order.method == "mobile_money" and order.status == "pending":
        lines.append("\n<i>Paiement automatique indisponible : vérifie le paiement à la main avant d'activer.</i>")
    kb = {"inline_keyboard": []}
    if order.status == "pending":
        kb["inline_keyboard"].append(
            [
                {"text": "✅ Paiement reçu : activer", "callback_data": f"pl:ok:{order.ref}"},
                {"text": "🚫 Annuler", "callback_data": f"pl:no:{order.ref}"},
            ]
        )
    return "\n".join(lines), kb


async def notify_new_order(order: PlanOrder, user: User) -> None:
    text, kb = order_card(order, user)
    await tg_http.notify_admins(text, keyboard=kb)


async def settle(db: AsyncSession, ref: str, paid: bool = True) -> tuple[PlanOrder | None, User | None, str]:
    """Passe une commande à « paid » (et active le plan) ou « cancelled ". Idempotent.

    Renvoie (commande, utilisateur, message) ; message = « ok », « deja » ou « inconnue ».
    """
    order = (await db.execute(select(PlanOrder).where(PlanOrder.ref == ref.strip().upper()))).scalar_one_or_none()
    if order is None:
        return None, None, "inconnue"
    user = await db.get(User, order.user_id)
    if order.status != "pending":
        return order, user, "deja"
    # prise atomique : même si le webhook et l'admin répondent en même temps, une seule activation
    new_status = "paid" if paid else "cancelled"
    claimed = await db.execute(
        update(PlanOrder)
        .where(PlanOrder.id == order.id, PlanOrder.status == "pending")
        .values(status=new_status, paid_at=datetime.now(timezone.utc) if paid else None)
    )
    await db.commit()
    if claimed.rowcount != 1:
        return order, user, "deja"
    await db.refresh(order)
    if paid and user is not None:
        try:
            await grant(db, user, order.plan, order.months)
        except plans.LifetimePlan:
            logger.info("commande %s payée mais le compte a déjà un plan à vie", order.ref)
    return order, user, "ok"


async def redeem(db: AsyncSession, user: User, code: str) -> User:
    """Active un code. Lève ValueError(message) : « inconnu », « utilisé » ou « à vie »."""
    norm = plans.normalize_code(code)
    row = (await db.execute(select(PlanCode).where(PlanCode.code == norm))).scalar_one_or_none()
    if row is None:
        raise ValueError("inconnu")
    if row.used_by is not None:
        raise ValueError("utilisé")
    # On vérifie d'abord qu'il y a de la place pour ce temps, puis on consomme le code (prise atomique)
    try:
        plans.apply_time(user.plan, user.plan_expires_at, row.plan, plans.months_to_days(row.months))
    except plans.LifetimePlan:
        raise ValueError("à vie")
    taken = await db.execute(
        update(PlanCode)
        .where(PlanCode.id == row.id, PlanCode.used_by.is_(None))
        .values(used_by=user.id, used_at=datetime.now(timezone.utc))
    )
    await db.commit()
    if taken.rowcount != 1:
        raise ValueError("utilisé")
    return await grant(db, user, row.plan, row.months)


_LABEL = "MagiStream {plan} {months} mois"


async def start_mobile_money(order: PlanOrder, user: User, country_code: str, operator: str, phone: str) -> dict:
    """Choisit le fournisseur du réseau et lance le paiement.

    SasPay (SoftPay) d'abord pour ses réseaux ; s'il est indisponible, MoneyFusion (si le pays le permet) ;
    sinon la commande reste en attente et l'admin la valide à la main.
    """
    if country_code.upper() == "MG":  # Madagascar : transfert international, activation à la main
        order.provider = "manual"
        return {"pay_url": None, "message": "Envoie le montant au numéro indiqué (transfert international), puis écris-nous avec la capture d'écran."}
    wanted = pay_catalog.operator_provider(country_code, operator)
    chain = {"saspay": ["saspay"] + (["moneyfusion"] if moneyfusion.supports(country_code) else []), "moneyfusion": ["moneyfusion"]}.get(wanted, [])
    full = pay_catalog.full_phone(country_code, phone)
    label = _LABEL.format(plan=plans.NAMES[order.plan], months=order.months)
    for prov in chain:
        try:
            if prov == "saspay":
                done = await saspay.softpay(order, country_code, operator, full, user.email)
                order.provider_ref, order.provider = done["id"], "saspay"
                if done["checkout_url"]:  # Wave, Orange Money, Djamo, carte : la personne doit passer par cette page
                    return {"pay_url": done["checkout_url"], "message": "Termine le paiement sur la page qui s'ouvre."}
                return {"pay_url": None, "message": "Valide le paiement sur ton téléphone (ton code secret), c'est tout."}
            token, url = await moneyfusion.create(order, user, full, label)
            order.provider, order.provider_ref = "moneyfusion", token
            return {"pay_url": url, "message": "Termine le paiement sur la page qui s'ouvre."}
        except (saspay.NotConfigured, saspay.NetworkUnavailable, moneyfusion.NotConfigured):
            continue
        except Exception:  # noqa: BLE001 — un fournisseur en panne ne bloque pas : on passe au suivant
            logger.exception("paiement %s impossible pour la commande %s", prov, order.ref)
            continue
    order.provider = "manual"
    return {"pay_url": None, "message": "Le paiement automatique est indisponible pour le moment : l'équipe valide ton paiement à la main."}


async def refresh_status(db: AsyncSession, order: PlanOrder) -> PlanOrder:
    """Une commande en attente chez SasPay ou MoneyFusion : on demande où en est le paiement et on active si payé."""
    if order.status != "pending" or not order.provider_ref:
        return order
    try:
        if order.provider == "saspay":
            state = await saspay.status(order.provider_ref)
        elif order.provider == "moneyfusion":
            state = await moneyfusion.status(order.provider_ref)
        else:
            return order
    except Exception:  # noqa: BLE001
        logger.warning("statut du paiement %s introuvable", order.ref, exc_info=True)
        return order
    if state in ("paid", "failed"):
        updated, user, res = await settle(db, order.ref, paid=state == "paid")
        if res == "ok" and updated and user:
            text, _kb = order_card(updated, user)
            await tg_http.notify_admins(text)
        return updated or order
    return order
