"""SasPay SoftPay : demande de paiement envoyée sur le téléphone, ou page de paiement (Wave, Orange Money, Djamo, carte).

Spécification : https://api.saspay.me/api/v1 (POST /payments/softpay/, GET /payments/{id}/verify/, webhook signé).
Clé secrète « sk_… » dans SASPAY_API_KEY (tableau de bord SasPay, section Développeur). Le serveur ne cherche la clé nulle part ailleurs.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import logging
import time
import uuid
from decimal import ROUND_HALF_UP, Decimal

import httpx

from config import settings
from services import pay_catalog

logger = logging.getLogger(__name__)


class NotConfigured(Exception):
    pass


class NetworkUnavailable(Exception):
    """SasPay refuse ce réseau (indisponible) : on bascule sur MoneyFusion."""


def configured() -> bool:
    return bool(settings.SASPAY_API_KEY)


def _json_env(raw: str) -> dict:
    try:
        return json.loads(raw) if raw else {}
    except ValueError:
        logger.warning("JSON invalide dans une variable de paiement : %s", raw[:60])
        return {}


def local_currency(country_code: str) -> str:
    return pay_catalog.CURRENCY.get(country_code.upper(), "XOF")


def local_amount(amount_fcfa: float, country_code: str) -> tuple[str, str] | None:
    """(montant en texte décimal, monnaie) dans la monnaie du pays. None si le taux manque (le pays passe alors en manuel)."""
    cur = local_currency(country_code)
    if cur in ("XOF", "XAF"):
        return f"{Decimal(str(amount_fcfa)).quantize(Decimal('1'), ROUND_HALF_UP)}.00", cur
    rate = _json_env(settings.PAY_RATES).get(cur)
    if not rate:
        return None
    value = Decimal(str(amount_fcfa)) / Decimal(str(rate))
    places = Decimal("1") if cur in ("GNF", "UGX", "CDF", "TZS", "RWF") else Decimal("0.01")
    return f"{value.quantize(places, ROUND_HALF_UP):.2f}", cur


def network_code(country_code: str, operator: str) -> str:
    key = f"{country_code.upper()}:{operator.lower()}"
    return _json_env(settings.SASPAY_NETWORK_MAP).get(key) or f"{operator.lower()}_{country_code.lower()}"


def _headers(idempotency: str | None = None) -> dict:
    h = {"Authorization": f"Bearer {settings.SASPAY_API_KEY}", "Content-Type": "application/json"}
    if idempotency:
        h["Idempotency-Key"] = str(uuid.uuid5(uuid.NAMESPACE_URL, idempotency))  # stable : un même essai ne débite jamais deux fois
    return h


def _body(data: dict) -> dict:
    return data.get("data") if isinstance(data.get("data"), dict) else data


async def softpay(order, country_code: str, operator: str, phone: str, email: str) -> dict:
    """Lance le paiement. Renvoie {"id": …, "checkout_url": … ou None}."""
    if not configured():
        raise NotConfigured()
    conv = local_amount(order.amount, country_code)
    if conv is None:
        raise NetworkUnavailable(f"pas de taux de change pour {country_code} (variable PAY_RATES)")
    amount, currency = conv
    payload = {
        "amount": amount,
        "currency": currency,
        "country": country_code.upper(),
        "network": network_code(country_code, operator),
        "description": f"MagiStream {order.plan} {order.months} mois ({order.ref})",
        "customer": {"email": email, "phone": f"+{phone.lstrip('+')}"},
    }
    async with httpx.AsyncClient(timeout=30) as client:
        r = await client.post(f"{settings.SASPAY_API_URL}/payments/softpay/", json=payload, headers=_headers(f"plan-{order.ref}"))
    data = r.json() if r.content else {}
    if not r.is_success:
        text = str(data).lower()
        if any(w in text for w in ("unavailable", "indisponible", "maintenance", "not supported", "network", "réseau")):
            raise NetworkUnavailable(str(data)[:200])
        raise RuntimeError(f"SasPay {r.status_code} : {str(data)[:200]}")
    d = _body(data)
    pid = d.get("id") or d.get("payment_id")
    if not pid:
        raise RuntimeError(f"SasPay : réponse sans identifiant : {str(data)[:200]}")
    return {"id": str(pid), "checkout_url": d.get("checkout_url") or None}


async def status(provider_ref: str) -> str:
    """« paid », « pending » ou « failed » (vérifié auprès de SasPay)."""
    async with httpx.AsyncClient(timeout=20) as client:
        r = await client.get(f"{settings.SASPAY_API_URL}/payments/{provider_ref}/verify/", headers=_headers())
    raw = str(_body(r.json() if r.content else {}).get("status", "")).lower()
    if raw in ("success", "succeeded", "paid", "completed", "successful"):
        return "paid"
    if raw in ("failed", "failure", "cancelled", "canceled", "expired", "rejected", "declined"):
        return "failed"
    return "pending"


def valid_signature(headers, raw_body: bytes) -> bool:
    """Signature du webhook : HMAC-SHA256 de « horodatage.corps » avec le secret whsec_…, horodatage de moins de 5 minutes."""
    secret = settings.SASPAY_WEBHOOK_SECRET
    if not secret:
        return True  # sans secret configuré, on se fie à la revérification auprès de SasPay (toujours faite)
    ts = headers.get("x-webhook-timestamp", "")
    sig = headers.get("x-webhook-signature", "")
    if not ts or not sig:
        return False
    try:
        if abs(time.time() - float(ts)) > 300:
            return False
    except ValueError:
        return False
    expected = hmac.new(secret.encode(), f"{ts}.".encode() + raw_body, hashlib.sha256).hexdigest()
    given = sig.split("=", 1)[-1].strip()
    return hmac.compare_digest(expected, given)
