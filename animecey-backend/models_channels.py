"""Canaux Telegram privés lus via MTProto (compte utilisateur) et fichiers indexés dedans."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import BigInteger, Boolean, DateTime, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ChannelSource(Base):
    """Un canal Telegram dans lequel l'API peut chercher (jamais utilisé sur le site)."""
    __tablename__ = "channel_sources"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    tg_chat_id: Mapped[int] = mapped_column(BigInteger, nullable=False, unique=True)   # -100…
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    username: Mapped[str | None] = mapped_column(String(100), nullable=True)
    # film, kdrama, cartoon, anime_mainstream, anime, anime_film, serie, autre (voir services/channel_search.CASCADES)
    category: Mapped[str] = mapped_column(String(24), nullable=False, default="autre")
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")
    last_scan_msg_id: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    last_scan_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class ChannelFile(Base):
    """Un fichier (vidéo/document) d'un canal, avec ce que le parseur a compris de sa légende et de son nom."""
    __tablename__ = "channel_files"
    __table_args__ = (
        UniqueConstraint("channel_id", "message_id", name="uq_channel_files_msg"),
        Index("ix_channel_files_title_norm", "title_norm"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    channel_id: Mapped[int] = mapped_column(Integer, ForeignKey("channel_sources.id", ondelete="CASCADE"), index=True, nullable=False)
    message_id: Mapped[int] = mapped_column(Integer, nullable=False)
    file_unique_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    file_name: Mapped[str | None] = mapped_column(String(500), nullable=True)
    caption: Mapped[str | None] = mapped_column(Text, nullable=True)
    size: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    duration: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # résultat du parseur (services/media_name.py)
    title: Mapped[str | None] = mapped_column(String(300), nullable=True)
    title_norm: Mapped[str] = mapped_column(String(300), nullable=False, default="", server_default="")
    search_text: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")   # tout le texte lisible, normalisé
    year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    season: Mapped[int | None] = mapped_column(Integer, nullable=True)
    episode: Mapped[int | None] = mapped_column(Integer, nullable=True)
    episode_end: Mapped[int | None] = mapped_column(Integer, nullable=True)
    kind: Mapped[str | None] = mapped_column(String(16), nullable=True)
    language: Mapped[str | None] = mapped_column(String(10), nullable=True)
    languages: Mapped[str | None] = mapped_column(String(80), nullable=True)   # « MULTI,VF »
    quality: Mapped[str | None] = mapped_column(String(10), nullable=True)
    confidence: Mapped[float] = mapped_column(nullable=False, default=0.0, server_default="0")
    posted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    indexed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class ApiKeyChannel(Base):
    """Quels canaux une clé d'API a le droit de lire (choisi avec les boutons de /apicanaux)."""
    __tablename__ = "api_key_channels"

    api_key_id: Mapped[int] = mapped_column(Integer, ForeignKey("api_keys.id", ondelete="CASCADE"), primary_key=True)
    channel_id: Mapped[int] = mapped_column(Integer, ForeignKey("channel_sources.id", ondelete="CASCADE"), primary_key=True)
