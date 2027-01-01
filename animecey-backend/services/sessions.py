"""Appareils connectés (App Android) : 1 écran en Gratuit, 2 en Pro, 6 en Mage.

L'app envoie X-Device-Id et X-Device-Name à chaque requête. Le site n'envoie rien : il n'est pas concerné.
Quand un nouvel appareil se connecte et que la limite est atteinte, la session la moins récemment utilisée est révoquée ;
cet appareil reçoit alors 401 « session_replaced » à sa prochaine requête et l'app prévient la personne.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from models_app import UserSession
from services import plans

TOUCH_EVERY = timedelta(minutes=2)  # on n'écrit « dernière activité » qu'au plus toutes les 2 minutes


def device_from(request: Request) -> tuple[str | None, str]:
    """(identifiant, nom) de l'appareil de l'App, ou (None, …) pour le site."""
    did = (request.headers.get("X-Device-Id") or "").strip()[:80] or None
    name = (request.headers.get("X-Device-Name") or "Android").strip()[:80] or "Android"
    return did, name


def kicked(code: str, message: str) -> HTTPException:
    return HTTPException(status_code=401, detail={"code": code, "message": message})


async def open_session(db: AsyncSession, user, device_id: str, device_name: str) -> UserSession:
    """Enregistre l'appareil (connexion) et révoque les plus anciennes sessions au-delà de la limite du plan."""
    now = datetime.now(timezone.utc)
    mine = (
        await db.execute(select(UserSession).where(UserSession.user_id == user.id, UserSession.device_id == device_id))
    ).scalar_one_or_none()
    limit = plans.user_limits(user).sessions
    others = (
        await db.execute(
            select(UserSession)
            .where(UserSession.user_id == user.id, UserSession.revoked_at.is_(None), UserSession.device_id != device_id)
            .order_by(UserSession.last_seen_at.asc())
        )
    ).scalars().all()
    # on garde (limite - 1) autres appareils : avec celui-ci, on arrive à la limite
    for old in others[: max(0, len(others) - (limit - 1))]:
        old.revoked_at = now
    if mine is None:
        mine = UserSession(user_id=user.id, device_id=device_id, device_name=device_name, created_at=now, last_seen_at=now)
        db.add(mine)
    else:
        mine.device_name = device_name
        mine.created_at = now
        mine.last_seen_at = now
        mine.revoked_at = None
    await db.commit()
    await db.refresh(mine)
    return mine


async def verify(db: AsyncSession, user, sid: int | None, device_id: str, device_name: str) -> None:
    """Contrôle la session d'une requête de l'App. Lève 401 session_replaced / session_expired."""
    if sid is None:  # jeton d'avant la mise à jour : on enregistre l'appareil maintenant
        await open_session(db, user, device_id, device_name)
        return
    s = await db.get(UserSession, sid)
    if s is None or s.user_id != user.id or s.device_id != device_id:
        raise kicked("session_expired", "Ta session a expiré. Reconnecte-toi.")
    if s.revoked_at is not None:
        raise kicked("session_replaced", "Quelqu'un a pris ta place sur cet écran.")
    now = datetime.now(timezone.utc)
    last = s.last_seen_at if s.last_seen_at.tzinfo else s.last_seen_at.replace(tzinfo=timezone.utc)
    if now - last > TOUCH_EVERY:
        s.last_seen_at = now
        s.device_name = device_name or s.device_name
        await db.commit()


async def is_alive(db: AsyncSession, user, sid: int | None, device_id: str) -> bool:
    """Pour les routes à connexion facultative : la session est-elle toujours valable ?"""
    if sid is None:
        return True
    s = await db.get(UserSession, sid)
    return bool(s and s.user_id == user.id and s.device_id == device_id and s.revoked_at is None)
