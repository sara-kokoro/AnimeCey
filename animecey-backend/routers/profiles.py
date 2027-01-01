"""Profils de « Qui regarde ? » : 1 en Gratuit, 2 en Pro, 6 en Mage. Un profil = un nom et une photo."""
from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import get_current_user
from database import get_db
from models import User
from models_app import Profile
from services import plans

router = APIRouter()


class ProfileIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=30)
    avatar: str = Field("", max_length=80)


class ProfileOut(BaseModel):
    id: int
    name: str
    avatar: str

    model_config = {"from_attributes": True}


def _clean(name: str) -> str:
    name = " ".join(name.split())
    if not name:
        raise HTTPException(422, "Donne un nom au profil.")
    return name[:30]


async def _mine(db: AsyncSession, user: User) -> list[Profile]:
    rows = (await db.execute(select(Profile).where(Profile.user_id == user.id).order_by(Profile.id))).scalars().all()
    if not rows:  # premier passage : le compte devient son premier profil (même photo que le compte)
        first = Profile(user_id=user.id, name=_clean(user.username), avatar=(user.avatar_url or "")[:80])
        db.add(first)
        await db.commit()
        await db.refresh(first)
        rows = [first]
    return list(rows)


@router.get("", response_model=List[ProfileOut])
async def list_profiles(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await _mine(db, user)


@router.post("", response_model=ProfileOut, status_code=201)
async def create_profile(body: ProfileIn, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    limit = plans.user_limits(user).profiles
    count = (await db.execute(select(func.count()).select_from(Profile).where(Profile.user_id == user.id))).scalar_one()
    if count >= limit:
        raise HTTPException(403, f"Ton plan permet {limit} profil{'s' if limit > 1 else ''}.")
    p = Profile(user_id=user.id, name=_clean(body.name), avatar=body.avatar)
    db.add(p)
    await db.commit()
    await db.refresh(p)
    return p


async def _get(db: AsyncSession, user: User, profile_id: int) -> Profile:
    p = await db.get(Profile, profile_id)
    if p is None or p.user_id != user.id:
        raise HTTPException(404, "Profil introuvable.")
    return p


@router.put("/{profile_id}", response_model=ProfileOut)
async def update_profile(profile_id: int, body: ProfileIn, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    p = await _get(db, user, profile_id)
    p.name = _clean(body.name)
    p.avatar = body.avatar
    await db.commit()
    await db.refresh(p)
    return p


@router.delete("/{profile_id}", status_code=204)
async def delete_profile(profile_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    p = await _get(db, user, profile_id)
    count = (await db.execute(select(func.count()).select_from(Profile).where(Profile.user_id == user.id))).scalar_one()
    if count <= 1:
        raise HTTPException(400, "Garde au moins un profil.")
    await db.delete(p)
    await db.commit()
