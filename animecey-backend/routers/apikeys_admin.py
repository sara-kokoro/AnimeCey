"""Gestion des clés de l'API privée (réservé aux administrateurs)."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import require_admin
from database import get_db
from models import User
from models_apikeys import ApiKey
from config import settings
from services.apikeys import generate_key, normalize_server_url

router = APIRouter()


class ApiKeyCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    rate_limit_per_min: int = Field(default=60, ge=1, le=6000)
    expires_in_days: Optional[int] = Field(default=None, ge=1, le=3650)
    server_url: Optional[str] = Field(default=None, max_length=500)


class ApiKeyOut(BaseModel):
    id: int
    name: str
    prefix: str
    server_url: Optional[str] = None
    rate_limit_per_min: int
    is_active: bool
    expires_at: Optional[datetime] = None
    last_used_at: Optional[datetime] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ApiKeyCreated(ApiKeyOut):
    key: str  # visible UNE seule fois, à la création


@router.post("", response_model=ApiKeyCreated, status_code=201)
async def create_key(body: ApiKeyCreate, _: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    raw, prefix, digest = generate_key()
    try:
        server_url = normalize_server_url(body.server_url or settings.API_PUBLIC_URL)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    expires = datetime.now(timezone.utc) + timedelta(days=body.expires_in_days) if body.expires_in_days else None
    row = ApiKey(
        name=body.name.strip(), prefix=prefix, server_url=server_url, key_hash=digest,
        rate_limit_per_min=body.rate_limit_per_min, expires_at=expires,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return ApiKeyCreated(**ApiKeyOut.model_validate(row).model_dump(), key=raw)


@router.get("", response_model=List[ApiKeyOut])
async def list_keys(_: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(ApiKey).order_by(ApiKey.created_at.desc()))).scalars().all()
    return [ApiKeyOut.model_validate(r) for r in rows]


@router.delete("/{key_id}", response_model=ApiKeyOut)
async def revoke_key(key_id: int, _: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    row = (await db.execute(select(ApiKey).where(ApiKey.id == key_id))).scalar_one_or_none()
    if row is None:
        raise HTTPException(404, "Clé introuvable")
    row.is_active = False
    await db.commit()
    await db.refresh(row)
    return ApiKeyOut.model_validate(row)


class ApiKeyPatch(BaseModel):
    server_url: str = Field(max_length=500)


@router.patch("/{key_id}", response_model=ApiKeyOut)
async def change_server_url(key_id: int, body: ApiKeyPatch, _: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    row = (await db.execute(select(ApiKey).where(ApiKey.id == key_id))).scalar_one_or_none()
    if row is None:
        raise HTTPException(404, "Clé introuvable")
    try:
        row.server_url = normalize_server_url(body.server_url)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    await db.commit()
    await db.refresh(row)
    return ApiKeyOut.model_validate(row)
