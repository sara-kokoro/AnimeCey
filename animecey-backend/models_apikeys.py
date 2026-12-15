"""Clés d'accès de l'API privée MagiStream (/api/v1)."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ApiKey(Base):
    __tablename__ = "api_keys"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    # Début de la clé (ex. « mgs_AbC123 ») : sert uniquement à la reconnaître dans la liste admin.
    prefix: Mapped[str] = mapped_column(String(16), nullable=False)
    # SHA-256 de la clé complète : la clé en clair n'est JAMAIS stockée.
    key_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    # Lien du serveur auquel cette clé est connectée (ex. https://mon-serveur.koyeb.app). Modifiable depuis le bot.
    server_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    # Autorisation d'envoyer des fichiers dans Telegram (POST /episodes/{id}/deliver). Désactivée par défaut.
    can_deliver: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    # Recherche dans les canaux Telegram privés (GET /search). Désactivée par défaut, réglée avec /apicanaux.
    channel_search: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    rate_limit_per_min: Mapped[int] = mapped_column(Integer, nullable=False, default=60, server_default="60")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
