from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from auth import get_current_user
from database import get_db
from models import User
from models_app import AppProfile
from services.app_policy import PROFILES, effective_plan

router = APIRouter()
class ProfileIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    avatar: str = Field(default="", max_length=500)

def dto(p): return {"id": p.id, "name": p.name, "avatar": p.avatar}
async def mine(db, uid, pid):
    p = (await db.execute(select(AppProfile).where(AppProfile.id == pid, AppProfile.user_id == uid))).scalar_one_or_none()
    if not p: raise HTTPException(404, "Profil introuvable")
    return p

@router.get("")
async def profiles(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(AppProfile).where(AppProfile.user_id == user.id).order_by(AppProfile.id))).scalars().all()
    if not rows:
        await db.execute(select(User.id).where(User.id == user.id).with_for_update())
        rows = (await db.execute(select(AppProfile).where(AppProfile.user_id == user.id))).scalars().all()
        if not rows:
            p = AppProfile(user_id=user.id, name=user.username, avatar=user.avatar_url or "")
            db.add(p); await db.commit(); rows = [p]
    return [dto(p) for p in rows]

@router.post("", status_code=201)
async def create_profile(body: ProfileIn, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    await db.execute(select(User.id).where(User.id == user.id).with_for_update())
    rows = (await db.execute(select(AppProfile).where(AppProfile.user_id == user.id))).scalars().all()
    if len(rows) >= PROFILES[effective_plan(user)]: raise HTTPException(403, "Limite de profils atteinte pour ton plan")
    p = AppProfile(user_id=user.id, name=body.name.strip(), avatar=body.avatar)
    if not p.name: raise HTTPException(422, "Nom requis")
    db.add(p); await db.commit(); return dto(p)

@router.put("/{pid}")
async def update_profile(pid: int, body: ProfileIn, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    p = await mine(db, user.id, pid)
    if not body.name.strip(): raise HTTPException(422, "Nom requis")
    p.name = body.name.strip(); p.avatar = body.avatar
    await db.commit(); return dto(p)

@router.delete("/{pid}", status_code=204)
async def delete_profile(pid: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    await db.execute(select(User.id).where(User.id == user.id).with_for_update())
    p = await mine(db, user.id, pid)
    rows = (await db.execute(select(AppProfile.id).where(AppProfile.user_id == user.id))).all()
    if len(rows) <= 1: raise HTTPException(409, "Conserve au moins un profil")
    await db.delete(p); await db.commit()
