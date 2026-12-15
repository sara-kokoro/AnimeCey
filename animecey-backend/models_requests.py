"""Recherches sans résultat (site, appli, API) : une ligne par demande, avec un compteur."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class MissingRequest(Base):
    __tablename__ = "missing_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    query: Mapped[str] = mapped_column(String(120), nullable=False)  # tel que tapé la première fois
    query_norm: Mapped[str] = mapped_column(String(120), nullable=False, unique=True, index=True)  # sans accents ni casse
    source: Mapped[str] = mapped_column(String(16), nullable=False, default="site")  # « site » ou « api »
    via: Mapped[str | None] = mapped_column(String(120), nullable=True)  # nom de la clé API, le cas échéant
    count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    status: Mapped[str] = mapped_column(String(8), nullable=False, default="open")  # « open » ou « done »
    first_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    last_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
