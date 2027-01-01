from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional

import bcrypt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import ExpiredSignatureError, JWTError, jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from database import get_db
from models import User, UserRole
from services import sessions

security = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))


def create_access_token(user_id: int, sid: int | None = None) -> str:
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES
    )
    payload = {"sub": str(user_id), "exp": expire}
    if sid is not None:  # session de l'App (appareil) : voir services/sessions.py
        payload["sid"] = sid
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def _decode_payload(token: str) -> dict:
    """Le contenu du jeton. Lève ExpiredSignatureError (périmé) ou JWTError (invalide)."""
    payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    if payload.get("sub") is None:
        raise JWTError("jeton sans utilisateur")
    int(payload["sub"])
    return payload


def _decode_token(token: str) -> Optional[int]:
    try:
        return int(_decode_payload(token)["sub"])
    except (JWTError, ValueError):
        return None


async def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: AsyncSession = Depends(get_db),
) -> User:
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentification requise",
        )
    device_id, device_name = sessions.device_from(request)
    try:
        payload = _decode_payload(credentials.credentials)
    except ExpiredSignatureError:
        if device_id:  # l'App sait quoi faire d'un code : elle déconnecte et prévient
            raise sessions.kicked("session_expired", "Ta session a expiré. Reconnecte-toi.")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token invalide ou expiré")
    except (JWTError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token invalide ou expiré",
        )
    result = await db.execute(select(User).where(User.id == int(payload["sub"])))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Utilisateur introuvable",
        )
    if device_id:  # appareil de l'App : on contrôle la session
        await sessions.verify(db, user, payload.get("sid"), device_id, device_name)
    return user


async def get_current_user_optional(
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: AsyncSession = Depends(get_db),
) -> Optional[User]:
    if credentials is None:
        return None
    try:
        payload = _decode_payload(credentials.credentials)
    except (JWTError, ValueError):
        return None
    result = await db.execute(select(User).where(User.id == int(payload["sub"])))
    user = result.scalar_one_or_none()
    if user is None:
        return None
    device_id, _name = sessions.device_from(request)
    if device_id and not await sessions.is_alive(db, user, payload.get("sid"), device_id):
        return None  # session remplacée : cette route reste ouverte, mais en visiteur
    return user


async def require_admin(
    user: User = Depends(get_current_user),
) -> User:
    if user.role != UserRole.admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Accès réservé aux administrateurs",
        )
    return user


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client:
        return request.client.host
    return "0.0.0.0"


def can_add_anime(user: Optional[User]) -> bool:
    """Seul le compte ADD_ANIME_EMAIL (admin@animecey.app) peut ajouter un animé."""
    return bool(user and user.email and user.email.strip().lower() == settings.ADD_ANIME_EMAIL.strip().lower())


async def require_anime_adder(user: User = Depends(get_current_user)) -> User:
    if not can_add_anime(user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Seul l'administrateur peut ajouter un animé",
        )
    return user
