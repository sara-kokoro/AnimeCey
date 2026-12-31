from datetime import datetime, timedelta, timezone
from fastapi import HTTPException
from sqlalchemy import select
from models import User
from models_app import AppSession
from services.app_policy import SESSIONS, displaced_sessions, effective_plan

async def check_device(db, user, request, login=False):
    device = request.headers.get("x-device-id", "").strip()
    if not device: return  # site inchangé
    if len(device) > 100: raise HTTPException(422, "Appareil invalide")
    now = datetime.now(timezone.utc)
    await db.execute(select(User.id).where(User.id == user.id).with_for_update())
    row = (await db.execute(select(AppSession).where(AppSession.user_id == user.id, AppSession.device_id == device))).scalar_one_or_none()
    if row and row.revoked_at and not login:
        raise HTTPException(401, {"code": "session_replaced"})
    if not row:
        row = AppSession(user_id=user.id, device_id=device)
        db.add(row)
    row.revoked_at = None
    row.device_name = request.headers.get("x-device-name", "Android")[:60]
    row.last_seen = now
    await db.flush()
    rows = (await db.execute(select(AppSession).where(AppSession.user_id == user.id, AppSession.revoked_at.is_(None), AppSession.last_seen >= now - timedelta(minutes=2)).order_by(AppSession.last_seen, AppSession.id))).scalars().all()
    for old in displaced_sessions(rows, SESSIONS[effective_plan(user)]): old.revoked_at = now
    await db.commit()
