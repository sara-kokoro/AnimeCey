"""Recherches sans résultat (site, appli, API) : une ligne par demande, avec un compteur."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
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
    status: Mapped[str] = mapped_column(String(8), nullable=False, default="open")  # « open », « done » ou « refused »
    # Demandes faites depuis une fiche TMDB (colonnes ajoutées par database._MIGRATIONS)
    tmdb_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    media_type: Mapped[str | None] = mapped_column(String(8), nullable=True)  # « movie » ou « tv »
    year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    poster_path: Mapped[str | None] = mapped_column(String(200), nullable=True)
    overview: Mapped[str | None] = mapped_column(Text, nullable=True)
    genres: Mapped[str | None] = mapped_column(String(200), nullable=True)
    orig_lang: Mapped[str | None] = mapped_column(String(8), nullable=True)  # langue d'origine TMDB (« ja » = animé)
    first_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    last_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)



class RequestSubscriber(Base):
    """Une personne à prévenir quand le titre d'une demande est disponible."""

    __tablename__ = "request_subscribers"
    __table_args__ = (UniqueConstraint("request_id", "channel", "contact", name="uq_request_sub"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    request_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("missing_requests.id", ondelete="CASCADE"), nullable=False, index=True
    )
    channel: Mapped[str] = mapped_column(String(10), nullable=False)  # « email » ou « telegram »
    contact: Mapped[str] = mapped_column(String(255), nullable=False)  # e-mail, ou @pseudo Telegram
    user_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    notified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
