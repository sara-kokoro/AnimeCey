"""Blog de Magi-Stream : articles éditoriaux et articles sponsorisés (vendus via Collaborator, etc.).

La table est créée automatiquement au démarrage (Base.metadata.create_all dans init_db) :
ce module doit être importé avant (il l'est par routers/blog.py).
"""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Integer, LargeBinary, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class BlogPost(Base):
    """Un article du blog. Le contenu est écrit en Markdown simplifié (voir BlogContent côté site)."""

    __tablename__ = "blog_posts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(160), unique=True, index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    excerpt: Mapped[str] = mapped_column(String(400), nullable=False, default="")
    content: Mapped[str] = mapped_column(Text, nullable=False)
    cover_url: Mapped[str | None] = mapped_column(String(600), nullable=True)
    author: Mapped[str] = mapped_column(String(80), nullable=False, default="Rédaction Magi-Stream")
    # Article payé par un annonceur : affiché avec la mention « sponsorisé »
    is_sponsored: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    sponsor_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    # Liens sortants d'un article sponsorisé : « dofollow » seulement si coché, sinon rel="sponsored nofollow"
    dofollow: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    published: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)


class BlogImage(Base):
    """Image envoyée depuis l'admin (illustration d'article ou couverture), servie par /api/blog/media/{id}."""

    __tablename__ = "blog_images"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    mime: Mapped[str] = mapped_column(String(40), nullable=False)
    data: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
