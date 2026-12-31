"""Demandes de titres depuis le site : résultats TMDB introuvables dans Magi-Stream + « Faire la demande »."""
from __future__ import annotations

import time
from collections import defaultdict, deque
from typing import Deque, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from datetime import datetime, timezone
from sqlalchemy import select, func
from models_app import AppRequestUsage
from services.app_policy import effective_plan, request_allowed, REQUESTS
from sqlalchemy.ext.asyncio import AsyncSession

from auth import get_current_user_optional
from database import get_db
from models import User
from services import media_requests

router = APIRouter()

_MAX_PER_HOUR = 15  # par adresse IP : garde-fou contre les envois en boucle
_hits: dict[str, Deque[float]] = defaultdict(deque)


def _ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    return (fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "?")) or "?"


class RequestIn(BaseModel):
    tmdb_id: int = Field(..., gt=0)
    media_type: Literal["movie", "tv"]
    channel: Literal["email", "telegram", "whatsapp"]
    contact: str = Field("", max_length=255)


@router.get("/search")
async def search_requestable(q: str = Query(..., min_length=2, max_length=80), db: AsyncSession = Depends(get_db)):
    """Titres TMDB correspondant à la recherche et absents du catalogue (affiche, nom, résumé, année, genres)."""
    try:
        return {"items": await media_requests.search_requestable(db, q.strip())}
    except Exception:  # noqa: BLE001 — TMDB injoignable : la recherche reste utilisable, sans suggestions
        return {"items": []}


@router.post("")
async def make_request(
    body: RequestIn,
    request: Request,
    user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
):
    if body.channel == "whatsapp":
        raise HTTPException(400, "WhatsApp arrive bientôt.")
    if request.headers.get("x-device-id"):
        if not user: raise HTTPException(401, "Connecte-toi pour faire une demande")
        await db.execute(select(User.id).where(User.id == user.id).with_for_update())
        day = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        used = (await db.execute(select(func.count()).select_from(AppRequestUsage).where(AppRequestUsage.user_id == user.id, AppRequestUsage.created_at >= day))).scalar_one()
        plan = effective_plan(user)
        if not request_allowed(plan, used): raise HTTPException(429, f"Limite atteinte : {REQUESTS[plan]} demandes par jour")
        db.add(AppRequestUsage(user_id=user.id))
        # La création de demande valide cette transaction ; une erreur annule aussi le compteur.
    else:
        now = time.monotonic()
        q = _hits[_ip(request)]
        while q and q[0] < now - 3600: q.popleft()
        if len(q) >= _MAX_PER_HOUR: raise HTTPException(429, "Trop de demandes pour le moment, réessaie plus tard.")
        q.append(now)
    try:
        return await media_requests.create_request(
            db, body.tmdb_id, body.media_type, body.channel, body.contact, user.id if user else None
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc))
