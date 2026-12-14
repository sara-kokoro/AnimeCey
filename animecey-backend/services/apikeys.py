"""Clés d'API privées : génération, vérification et limite de requêtes par minute."""
from __future__ import annotations

import hashlib
import secrets
import time
from collections import deque
from datetime import datetime, timedelta, timezone
from typing import Deque, Dict, Optional

from fastapi import Depends, Header, HTTPException, Response, status
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models_apikeys import ApiKey

KEY_PREFIX = "mgs_"
_TOUCH_EVERY = timedelta(minutes=1)  # on n'écrit last_used_at qu'une fois par minute et par clé


def hash_key(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def normalize_server_url(raw: str) -> str:
    """Nettoie un lien serveur : https://hote[/chemin] sans « / » final ni « /api/v1 ». Lève ValueError si invalide."""
    url = (raw or "").strip().strip("<>").rstrip("/")
    for suffix in ("/api/v1", "/api"):
        if url.lower().endswith(suffix):
            url = url[: -len(suffix)].rstrip("/")
    if not url.lower().startswith(("http://", "https://")) or " " in url or len(url) > 500 or "." not in url.split("//", 1)[1].split("/")[0] and "localhost" not in url:
        raise ValueError("Lien invalide : il doit commencer par https:// (ex. https://mon-serveur.koyeb.app)")
    return url


def base_url(server_url: Optional[str]) -> str:
    """Adresse de base de l'API pour ce lien serveur."""
    return f"{(server_url or '').rstrip('/')}/api/v1" if server_url else "/api/v1"


def generate_key() -> tuple[str, str, str]:
    """Retourne (clé en clair, préfixe affichable, hash). La clé en clair n'est montrée qu'une fois."""
    raw = KEY_PREFIX + secrets.token_urlsafe(32)
    return raw, raw[:12], hash_key(raw)


# ── Limite de requêtes (fenêtre glissante de 60 s, en mémoire, par instance) ──────────
_hits: Dict[int, Deque[float]] = {}


def check_rate_limit(key_id: int, limit: int, now: Optional[float] = None) -> tuple[bool, int, int]:
    """Retourne (autorisé, restant, secondes avant nouvelle tentative)."""
    now = time.monotonic() if now is None else now
    q = _hits.setdefault(key_id, deque())
    while q and q[0] <= now - 60:
        q.popleft()
    if len(q) >= limit:
        return False, 0, max(1, int(60 - (now - q[0])) + 1)
    q.append(now)
    return True, limit - len(q), 0


_daily: Dict[int, tuple[str, int]] = {}


def check_daily_quota(key_id: int, limit: int, today: Optional[str] = None) -> bool:
    """Compte un envoi pour cette clé aujourd'hui (UTC). False si le quota du jour est atteint."""
    today = today or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    day, n = _daily.get(key_id, (today, 0))
    if day != today:
        n = 0
    if n >= limit:
        _daily[key_id] = (today, n)
        return False
    _daily[key_id] = (today, n + 1)
    return True


def _extract(x_api_key: Optional[str], authorization: Optional[str]) -> Optional[str]:
    if x_api_key:
        return x_api_key.strip()
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
        if token.startswith(KEY_PREFIX):
            return token
    return None


async def require_api_key(
    response: Response,
    db: AsyncSession = Depends(get_db),
    x_api_key: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
) -> ApiKey:
    raw = _extract(x_api_key, authorization)
    if not raw or not raw.startswith(KEY_PREFIX):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Clé d'API manquante (en-tête X-API-Key)")

    key = (await db.execute(select(ApiKey).where(ApiKey.key_hash == hash_key(raw)))).scalar_one_or_none()
    now = datetime.now(timezone.utc)
    if key is None or not key.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Clé d'API invalide ou révoquée")
    if key.expires_at is not None and key.expires_at <= now:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Clé d'API expirée")

    ok, remaining, retry = check_rate_limit(key.id, key.rate_limit_per_min)
    response.headers["X-RateLimit-Limit"] = str(key.rate_limit_per_min)
    response.headers["X-RateLimit-Remaining"] = str(remaining)
    if not ok:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Trop de requêtes : limite de la clé atteinte",
            headers={"Retry-After": str(retry), "X-RateLimit-Remaining": "0"},
        )

    if key.last_used_at is None or now - key.last_used_at > _TOUCH_EVERY:
        await db.execute(update(ApiKey).where(ApiKey.id == key.id).values(last_used_at=now))
        await db.commit()
    return key
