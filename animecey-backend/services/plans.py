"""Plans de l'App Android (Gratuit, Pro, Mage) : droits, prix, durées, codes et ajout de temps.

Les chiffres sont ceux de l'app (src/lib/entitlements.ts et src/mobile/lib/plans.ts) : le serveur applique les mêmes règles.
"""
from __future__ import annotations

import math
import os
import re
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

PLANS = ("free", "pro", "mage")
PAID = ("pro", "mage")
RANK = {"free": 0, "pro": 1, "mage": 2}
NAMES = {"free": "Gratuit", "pro": "Pro", "mage": "Mage"}


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, "") or default)
    except ValueError:
        return default


@dataclass(frozen=True)
class Limits:
    sessions: int              # appareils connectés en même temps
    profiles: int              # profils dans « Qui regarde ? »
    requests_per_day: int | None   # demandes de titres par jour (None = illimité)
    downloads_per_day: int | None  # téléchargements par jour, minuit UTC (None = illimité)
    speed: int                 # 0 standard, 1 plus rapide, 2 extrêmement rapide
    wait_for_ad: bool          # attente avec pub avant un téléchargement


LIMITS: dict[str, Limits] = {
    "free": Limits(1, 1, 5, _env_int("DOWNLOAD_DAILY_LIMIT", 10), 0, True),
    "pro": Limits(2, 2, 15, 30, 1, False),
    "mage": Limits(6, 6, None, None, 2, False),
}


def limits_for(plan: str) -> Limits:
    return LIMITS.get(plan, LIMITS["free"])


def _aware(d: datetime | None) -> datetime | None:
    if d is not None and d.tzinfo is None:
        return d.replace(tzinfo=timezone.utc)
    return d


def effective_plan(plan: str | None, expires_at: datetime | None, now: datetime | None = None) -> str:
    """Le plan réellement actif : un plan payant dont la date est passée vaut « free »."""
    if plan not in PAID:
        return "free"
    expires_at = _aware(expires_at)
    if expires_at is not None and expires_at <= (now or datetime.now(timezone.utc)):
        return "free"
    return plan


def user_plan(user) -> str:
    return effective_plan(getattr(user, "plan", None), getattr(user, "plan_expires_at", None))


def user_limits(user) -> Limits:
    return limits_for(user_plan(user))


# ───────────────────────── Prix (mêmes calculs que l'app) ─────────────────────────

DISCOUNT = 0.17  # sur 3 mois et 1 an
MONTHLY_XOF = {"pro": 600, "mage": 1200}
MONTHLY_WORLD = {"pro": 1, "mage": 2}  # euros ou dollars, au même chiffre
MONTHS = (1, 3, 12)
CURRENCIES = ("XOF", "EUR", "USD")


def _js_round(x: float) -> int:
    """Math.round de JavaScript (la moitié monte), pour tomber sur les mêmes prix que l'app."""
    return math.floor(x + 0.5)


def price(plan: str, months: int, currency: str = "XOF") -> float:
    if plan not in PAID or months not in MONTHS or currency not in CURRENCIES:
        raise ValueError("Plan, durée ou monnaie inconnus.")
    if currency == "XOF":
        base = MONTHLY_XOF[plan] * months
        return float(base if months <= 1 else _js_round(base * (1 - DISCOUNT) / 10) * 10)
    base = MONTHLY_WORLD[plan] * months
    return float(base) if months <= 1 else _js_round(base * (1 - DISCOUNT) * 100) / 100


def months_to_days(months: int) -> int:
    return {1: 30, 3: 90, 12: 365}.get(months, 30 * months)


# ───────────────────────── Ajouter du temps de plan ─────────────────────────

_UNITS = {"pro": 1, "mage": 2}  # Mage vaut deux fois Pro : un jour de Mage = deux jours de Pro


class LifetimePlan(Exception):
    """Le compte a déjà un plan payant sans date de fin."""


def apply_time(
    cur_plan: str | None,
    cur_expires: datetime | None,
    new_plan: str,
    days: float,
    now: datetime | None = None,
) -> tuple[str, datetime]:
    """Ajoute `days` jours de `new_plan` à un compte et renvoie (plan, fin).

    - compte gratuit (ou plan périmé) : le plan acheté commence maintenant ;
    - même plan : la durée s'ajoute à celle qui reste ;
    - plan différent : le temps restant et le temps acheté sont additionnés à valeur égale
      (un jour de Mage = deux jours de Pro) et le compte passe au plus haut des deux plans.
      Ex. : 30 jours de Pro restants + un code Mage de 30 jours = Mage pour 45 jours.
    """
    now = now or datetime.now(timezone.utc)
    cur_expires = _aware(cur_expires)
    active = effective_plan(cur_plan, cur_expires, now)
    if active == "free":
        return new_plan, now + timedelta(days=days)
    if cur_expires is None:
        raise LifetimePlan()
    remaining = max(0.0, (cur_expires - now).total_seconds() / 86400)
    if active == new_plan:
        return active, cur_expires + timedelta(days=days)
    value = remaining * _UNITS[active] + days * _UNITS[new_plan]
    top = active if RANK[active] > RANK[new_plan] else new_plan
    return top, now + timedelta(days=value / _UNITS[top])


# ───────────────────────── Codes et références ─────────────────────────

_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # sans 0, O, 1, I : faciles à recopier


def new_code() -> str:
    """Un code d'activation : 16 caractères sans tirets (MAGI + 12)."""
    return "MAGI" + "".join(secrets.choice(_ALPHABET) for _ in range(12))


def pretty_code(code: str) -> str:
    """MAGIK7Q2M9XD4HPR -> MAGI-K7Q2-M9XD-4HPR"""
    c = normalize_code(code)
    return "-".join([c[:4], *[c[i : i + 4] for i in range(4, len(c), 4)]])


def normalize_code(text: str | None) -> str:
    return re.sub(r"[^A-Z0-9]", "", (text or "").upper())


def new_ref() -> str:
    """Référence d'une commande : MG + 8 caractères."""
    return "MG" + "".join(secrets.choice(_ALPHABET) for _ in range(8))
