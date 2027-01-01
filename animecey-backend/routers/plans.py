"""Plans de l'App : commande (checkout), activation par code (redeem) et webhook de paiement."""
from __future__ import annotations

import hmac
import json
import re
import time
from collections import defaultdict, deque
from typing import Deque, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from auth import get_current_user
from config import settings
from database import get_db
from models import User
from models_app import PlanOrder
from schemas import UserPublic
from sqlalchemy import select

from services import moneyfusion, pay_catalog, plan_orders, plans, saspay, tg_http

router = APIRouter()

_fails: dict[str, Deque[float]] = defaultdict(deque)  # essais de code ratés : 10 par 10 minutes et par appareil / IP
_PHONE = re.compile(r"^\+?\d{8,15}$")


class CheckoutIn(BaseModel):
    plan: str
    months: int
    method: str = "mobile_money"   # mobile_money | paypal | crypto
    operator: Optional[str] = Field(None, max_length=24)  # réseau Mobile Money : orange, wave, mtn…
    country: Optional[str] = Field(None, max_length=2)
    currency: Optional[str] = Field(None, max_length=3)
    phone: Optional[str] = Field(None, max_length=24)


class RedeemIn(BaseModel):
    code: str = Field(..., min_length=4, max_length=40)


def _ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    return (fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "?")) or "?"


@router.get("/prices")
async def prices():
    """Tous les prix, tels que l'app les affiche (pratique pour vérifier)."""
    return {
        "discount_percent": 17,
        "plans": {
            p: {
                "XOF": {str(m): plans.price(p, m, "XOF") for m in plans.MONTHS},
                "EUR": {str(m): plans.price(p, m, "EUR") for m in plans.MONTHS},
                "USD": {str(m): plans.price(p, m, "USD") for m in plans.MONTHS},
            }
            for p in plans.PAID
        },
    }


@router.get("/payment-options")
async def payment_options():
    """Pays et réseaux Mobile Money acceptés, + PayPal et crypto (manuels) proposés partout."""
    return {
        "countries": pay_catalog.options(),
        "manual": {
            "paypal": {"enabled": bool(settings.PAYPAL_EMAIL or settings.PAYPAL_ME), "email": settings.PAYPAL_EMAIL or None},
            "crypto": {"enabled": True, "coins": pay_catalog.CRYPTO_COINS, "usdt_networks": pay_catalog.USDT_NETWORKS},
        },
        "contact": {
            "telegram": settings.PAY_CONTACT_TELEGRAM or None,
            "whatsapp": settings.PAY_CONTACT_WHATSAPP or None,
            "email": settings.PAY_CONTACT_EMAIL or None,
        },
    }


@router.post("/checkout")
async def checkout(body: CheckoutIn, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Crée la commande. Le prix est toujours recalculé ici : on ne fait jamais confiance au prix de l'app.

    - mobile_money : pays + réseau + numéro. Paiement automatique (SasPay, sinon MoneyFusion), sinon validation manuelle.
    - paypal / crypto : paiement manuel. La personne t'écrit avec sa capture ; tu actives dans le bot.
    """
    if body.plan not in plans.PAID or body.months not in plans.MONTHS:
        raise HTTPException(400, "Plan ou durée invalide.")
    method = body.method if body.method in ("mobile_money", "paypal", "crypto") else "mobile_money"
    country_code = (body.country or "").upper()
    operator = (body.operator or "").lower() or None
    phone = None
    if method == "mobile_money":
        currency = "USD" if country_code == "MG" else "XOF"  # Madagascar : transfert international, prix en dollars
        if country_code == "MG":
            operator = "manual"
        if not pay_catalog.country(country_code) or not operator or not pay_catalog.operator_provider(country_code, operator):
            raise HTTPException(400, "Choisis ton pays et ton réseau Mobile Money.")
        phone = re.sub(r"[\s().-]", "", body.phone or "")
        if not _PHONE.match(phone):
            raise HTTPException(400, "Numéro de téléphone invalide.")
    else:
        cur = (body.currency or "").upper()
        currency = "USD" if method == "crypto" else (cur if cur in ("EUR", "USD") else "EUR")
        if body.phone:
            phone = re.sub(r"[\s().-]", "", body.phone)[:24] or None
    order = PlanOrder(
        ref=plans.new_ref(), user_id=user.id, plan=body.plan, months=body.months,
        amount=plans.price(body.plan, body.months, currency), currency=currency, method=method,
        country=country_code[:2] or None, operator=operator, phone=phone,
    )
    db.add(order)
    await db.flush()
    pay_url, message, manual = None, "", method != "mobile_money"
    if method == "mobile_money":
        started = await plan_orders.start_mobile_money(order, user, country_code, operator, phone)
        pay_url, message = started["pay_url"], started["message"]
        manual = order.provider == "manual"
    else:
        order.provider = "manual"
        pay_url = plan_orders.pay_url(order, user) if method == "paypal" else None
        message = "Envoie le paiement, puis écris-nous avec une capture d'écran : on active ton plan aussitôt."
    await db.commit()
    await db.refresh(order)
    await plan_orders.notify_new_order(order, user)
    out = {
        "ref": order.ref, "amount": order.amount, "currency": order.currency, "pay_url": pay_url,
        "provider": order.provider, "method": method, "manual": manual, "message": message,
    }
    if manual:
        out["contact"] = {
            "telegram": settings.PAY_CONTACT_TELEGRAM or None,
            "whatsapp": settings.PAY_CONTACT_WHATSAPP or None,
            "email": settings.PAY_CONTACT_EMAIL or None,
        }
    if method == "mobile_money" and country_code == "MG":
        out["pay_to"] = {"country": "CD", "number": settings.MG_PAY_NUMBER or None, "name": settings.MG_PAY_NAME or None, "network": settings.MG_PAY_NETWORK or None}
    elif method == "mobile_money" and order.provider == "saspay":
        conv = saspay.local_amount(order.amount, country_code)
        if conv:
            out["local_amount"], out["local_currency"] = conv
    if method == "paypal":
        out["paypal_email"] = settings.PAYPAL_EMAIL or None
    if method == "crypto":
        out["coins"], out["usdt_networks"] = pay_catalog.CRYPTO_COINS, pay_catalog.USDT_NETWORKS
    return out


@router.get("/orders/{ref}")
async def order_status(ref: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """L'App appelle ceci toutes les quelques secondes après un paiement : dès qu'il est payé, le plan est actif."""
    order = (await db.execute(select(PlanOrder).where(PlanOrder.ref == ref.upper()))).scalar_one_or_none()
    if order is None or order.user_id != user.id:
        raise HTTPException(404, "Commande introuvable.")
    order = await plan_orders.refresh_status(db, order)
    await db.refresh(user)
    return {"ref": order.ref, "status": order.status, "provider": order.provider, "user": UserPublic.model_validate(user)}


async def _settle_from_provider(db: AsyncSession, order: PlanOrder | None):
    if order is not None:
        await plan_orders.refresh_status(db, order)  # on redemande toujours le statut au fournisseur : jamais cru sur parole
    return {"ok": True}


@router.post("/webhook/moneyfusion")
async def webhook_moneyfusion(request: Request, db: AsyncSession = Depends(get_db)):
    try:
        data = await request.json()
    except Exception:  # noqa: BLE001
        data = {}
    token = str((data or {}).get("tokenPay") or (data or {}).get("token") or "")
    order = None
    if token:
        order = (await db.execute(select(PlanOrder).where(PlanOrder.provider == "moneyfusion", PlanOrder.provider_ref == token))).scalar_one_or_none()
    return await _settle_from_provider(db, order)


@router.post("/webhook/saspay")
async def webhook_saspay(request: Request, db: AsyncSession = Depends(get_db)):
    raw = await request.body()
    if not saspay.valid_signature(request.headers, raw):
        raise HTTPException(401, "Signature invalide.")
    try:
        data = json.loads(raw or b"{}")
    except ValueError:
        data = {}
    data = data if isinstance(data, dict) else {}
    inner = data.get("data") if isinstance(data.get("data"), dict) else data
    key = str(inner.get("id") or inner.get("payment_id") or data.get("id") or inner.get("reference") or "")
    order = None
    if key:
        order = (
            await db.execute(select(PlanOrder).where((PlanOrder.provider_ref == key) | (PlanOrder.ref == key.upper())))
        ).scalar_one_or_none()
    return await _settle_from_provider(db, order)


@router.post("/redeem", response_model=UserPublic)
async def redeem(body: RedeemIn, request: Request, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Active un code. Renvoie le compte à jour (avec son nouveau plan)."""
    key = f"{user.id}:{_ip(request)}"
    now = time.monotonic()
    q = _fails[key]
    while q and q[0] < now - 600:
        q.popleft()
    if len(q) >= 10:
        raise HTTPException(429, "Trop d'essais. Réessaie dans quelques minutes.")
    try:
        updated = await plan_orders.redeem(db, user, body.code)
    except ValueError as exc:
        why = str(exc)
        if why == "inconnu":
            q.append(now)
            raise HTTPException(404, "Ce code n'existe pas. Vérifie les lettres et les chiffres.")
        if why == "utilisé":
            q.append(now)
            raise HTTPException(409, "Ce code a déjà été utilisé.")
        raise HTTPException(409, "Ton plan est déjà actif sans date de fin : ce code ne peut pas s'y ajouter. Écris à l'équipe.")
    return UserPublic.model_validate(updated)


@router.post("/webhook")
async def webhook(request: Request, db: AsyncSession = Depends(get_db)):
    """Appelé par ton service de paiement quand une commande est payée.

    Sécurité : en-tête X-Webhook-Secret (ou ?secret=) égal à PLAN_WEBHOOK_SECRET. Corps JSON : la référence de la commande
    (« ref », « reference » ou « merchant_reference ») et un statut de réussite (« paid », « success », « completed »…).
    """
    secret = settings.PLAN_WEBHOOK_SECRET
    if not secret:
        raise HTTPException(503, "Webhook non configuré (PLAN_WEBHOOK_SECRET).")
    given = request.headers.get("x-webhook-secret") or request.query_params.get("secret") or ""
    if not hmac.compare_digest(given.encode(), secret.encode()):
        raise HTTPException(401, "Secret invalide.")
    try:
        data = await request.json()
    except Exception:  # noqa: BLE001
        data = {}
    if not isinstance(data, dict):
        data = {}
    inner = data.get("data") if isinstance(data.get("data"), dict) else {}
    ref = str(data.get("ref") or data.get("reference") or data.get("merchant_reference") or inner.get("ref") or inner.get("reference") or "")
    state = str(data.get("status") or data.get("state") or inner.get("status") or "").lower()
    if not ref:
        raise HTTPException(400, "Référence de commande manquante.")
    ok_states = {"paid", "success", "succeeded", "successful", "completed", "complete", "approved", "done"}
    ko_states = {"failed", "failure", "cancelled", "canceled", "expired", "rejected", "declined"}
    if state in ok_states:
        order, user, res = await plan_orders.settle(db, ref, paid=True)
    elif state in ko_states:
        order, user, res = await plan_orders.settle(db, ref, paid=False)
    else:
        return {"ok": True, "ignored": True}
    if res == "inconnue":
        raise HTTPException(404, "Commande inconnue.")
    if res == "ok" and order and user:
        text, kb = plan_orders.order_card(order, user)
        await tg_http.notify_admins(text)
    return {"ok": True, "status": order.status if order else None}
