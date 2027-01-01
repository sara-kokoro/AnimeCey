"""MoneyFusion : page de paiement Mobile Money (fournisseur de secours, et réseau du Mali, Niger, Guinée, Tchad).

À VÉRIFIER avec ton espace MoneyFusion : cette version suit l'API « paiement » telle que je la connais
(POST sur l'URL API de ton application, puis statut par GET /paiementNotif/<token>).
Le webhook n'est jamais cru sur parole : on redemande le statut à MoneyFusion avant d'activer un plan.
"""
from __future__ import annotations

import logging

import httpx

from config import settings

logger = logging.getLogger(__name__)
STATUS_URL = "https://www.pay.moneyfusion.net/paiementNotif/{token}"


class NotConfigured(Exception):
    pass


def configured() -> bool:
    return bool(settings.MONEYFUSION_API_URL)


def supports(country_code: str) -> bool:
    return country_code.upper() in {c.strip().upper() for c in settings.MONEYFUSION_COUNTRIES.split(",")}


async def create(order, user, phone: str, label: str) -> tuple[str, str]:
    """Crée le paiement. Renvoie (token, url de la page de paiement)."""
    if not configured():
        raise NotConfigured()
    base = settings.PUBLIC_BASE_URL
    payload = {
        "totalPrice": int(round(order.amount)),
        "article": [{label: int(round(order.amount))}],
        "personal_Info": [{"ref": order.ref, "user_id": user.id}],
        "numeroSend": phone,
        "nomclient": (user.username or "Client")[:40],
        "return_url": settings.SITE_URL,
    }
    if base:
        payload["webhook_url"] = f"{base}/api/plans/webhook/moneyfusion"
    async with httpx.AsyncClient(timeout=25) as client:
        r = await client.post(settings.MONEYFUSION_API_URL, json=payload)
    data = r.json()
    if not (r.is_success and data.get("statut") and data.get("url") and data.get("token")):
        raise RuntimeError(f"MoneyFusion : {str(data)[:200]}")
    return str(data["token"]), str(data["url"])


async def status(token: str) -> str:
    """« paid », « pending » ou « failed »."""
    async with httpx.AsyncClient(timeout=20) as client:
        r = await client.get(STATUS_URL.format(token=token))
    raw = str(((r.json() or {}).get("data") or {}).get("statut", "")).lower()
    if raw == "paid":
        return "paid"
    if raw in ("failure", "failed", "no paid", "cancelled", "canceled"):
        return "failed"
    return "pending"
