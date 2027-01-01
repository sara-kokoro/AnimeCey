"""Tables de l'application Android : appareils, profils, plans, codes, commandes, blog (likes, commentaires, pack).

Créées toutes seules au démarrage (Base.metadata.create_all dans init_db) : ce module est importé par main.py.
"""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class UserSession(Base):
    """Un appareil connecté à un compte. Au-delà de la limite du plan, la session la moins récente est révoquée."""

    __tablename__ = "user_sessions"
    __table_args__ = (UniqueConstraint("user_id", "device_id", name="uq_session_user_device"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    device_id: Mapped[str] = mapped_column(String(80), nullable=False)
    device_name: Mapped[str] = mapped_column(String(80), nullable=False, default="Android")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Profile(Base):
    """Un profil de « Qui regarde ? » : un nom et une photo (clé courte, ex. « anime-00489e79e0 »)."""

    __tablename__ = "profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(30), nullable=False)
    avatar: Mapped[str] = mapped_column(String(80), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class PlanCode(Base):
    """Un code d'activation à usage unique, créé par l'admin dans le bot (/code)."""

    __tablename__ = "plan_codes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(24), unique=True, index=True, nullable=False)  # sans tirets, en majuscules
    plan: Mapped[str] = mapped_column(String(8), nullable=False)  # « pro » ou « mage »
    months: Mapped[int] = mapped_column(Integer, nullable=False)
    note: Mapped[str | None] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    used_by: Mapped[int | None] = mapped_column(Integer, nullable=True)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class PlanOrder(Base):
    """Une commande de plan (checkout). Elle passe à « paid » par le webhook ou par /planvalider dans le bot."""

    __tablename__ = "plan_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ref: Mapped[str] = mapped_column(String(20), unique=True, index=True, nullable=False)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    plan: Mapped[str] = mapped_column(String(8), nullable=False)
    months: Mapped[int] = mapped_column(Integer, nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)  # XOF, EUR ou USD
    method: Mapped[str] = mapped_column(String(14), nullable=False, default="mobile_money")
    operator: Mapped[str | None] = mapped_column(String(24), nullable=True)   # réseau choisi : « orange », « wave »…
    provider: Mapped[str | None] = mapped_column(String(12), nullable=True)   # « saspay », « moneyfusion » ou « manual »
    provider_ref: Mapped[str | None] = mapped_column(String(120), nullable=True)  # identifiant côté fournisseur
    country: Mapped[str | None] = mapped_column(String(2), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    status: Mapped[str] = mapped_column(String(10), nullable=False, default="pending")  # pending | paid | cancelled
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class BlogLike(Base):
    __tablename__ = "blog_likes"
    __table_args__ = (UniqueConstraint("post_id", "user_id", name="uq_blog_like"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    post_id: Mapped[int] = mapped_column(Integer, ForeignKey("blog_posts.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class BlogComment(Base):
    __tablename__ = "blog_comments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    post_id: Mapped[int] = mapped_column(Integer, ForeignKey("blog_posts.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    content: Mapped[str] = mapped_column(String(1000), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, index=True)


class BlogPack(Base):
    """Le blog tel que l'App le garde : un instantané, mis à jour par « Actualiser le blog » (une seule ligne)."""

    __tablename__ = "blog_pack"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    version: Mapped[str] = mapped_column(String(40), nullable=False)
    payload: Mapped[str] = mapped_column(Text, nullable=False)  # JSON : liste d'articles
    built_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class BroadcastImage(Base):
    """Image d'un broadcast, gardée quelques jours seulement (nettoyée à chaque envoi)."""

    __tablename__ = "broadcast_images"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    mime: Mapped[str] = mapped_column(String(40), nullable=False)
    data: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, index=True)
    kept: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
