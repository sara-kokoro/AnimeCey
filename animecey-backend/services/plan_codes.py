from __future__ import annotations
import secrets, string
from datetime import datetime, timedelta, timezone
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from fastapi import HTTPException
from models import User
from models_payments import PlanCode

def generate_code() -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "MAGI-" + "-".join("".join(secrets.choice(alphabet) for _ in range(4)) for _ in range(3))

async def issue_code(db: AsyncSession, plan: str, months: int, order_id: int | None = None) -> PlanCode:
    if plan not in ("pro", "mage") or months not in (1,3,12):
        raise HTTPException(422, "Plan ou durée invalide")
    for _ in range(5):
        code=generate_code()
        if not (await db.execute(select(PlanCode).where(PlanCode.code==code))).scalar_one_or_none():
            row=PlanCode(code=code,plan=plan,months=months,order_id=order_id)
            db.add(row); await db.flush(); return row
    raise RuntimeError("Impossible de générer un code unique")

async def redeem_code(db: AsyncSession, user: User, code: str) -> User:
    row=(await db.execute(select(PlanCode).where(PlanCode.code==code.upper().strip()).with_for_update())).scalar_one_or_none()
    if not row or not row.is_active or row.used_by is not None:
        raise HTTPException(404,"Code invalide ou déjà utilisé")
    now=datetime.now(timezone.utc); expiry=user.plan_expires_at
    if expiry and expiry.tzinfo is None: expiry=expiry.replace(tzinfo=timezone.utc)
    start=expiry if user.plan in ("pro","mage") and expiry and expiry>now else now
    user.plan=row.plan; user.plan_expires_at=start+timedelta(days=30*row.months)
    row.used_by=user.id; row.used_at=now; row.is_active=False
    if row.order_id:
        from models_payments import PlanOrder
        order=await db.get(PlanOrder,row.order_id)
        if order: order.status="paid"; order.activated_at=now
    await db.commit(); await db.refresh(user)
    return user
