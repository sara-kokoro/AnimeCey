"""Règles métier Android ; aucun prix ou droit ne dépend du client."""
from datetime import datetime, timezone

SESSIONS = {"free": 1, "pro": 2, "mage": 6}
REQUESTS = {"free": 5, "pro": 15, "mage": None}
PROFILES = {"free": 1, "pro": 2, "mage": 6}

def effective_plan(user, now=None):
    now = now or datetime.now(timezone.utc)
    plan = user.plan if user.plan in ("pro", "mage") else "free"
    expiry = user.plan_expires_at
    if expiry and expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=timezone.utc)
    return "free" if plan != "free" and (not expiry or expiry <= now) else plan

def request_allowed(plan, used):
    limit = REQUESTS[plan]
    return limit is None or used < limit

def displaced_sessions(rows, limit):
    return rows[:max(0, len(rows) - limit)]
