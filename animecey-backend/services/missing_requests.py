"""Enregistre les recherches qui ne donnent rien et prévient les admins dans le bot.

Ne casse JAMAIS la recherche : toute erreur est avalée (et journalisée).
"""
from __future__ import annotations

import asyncio
import logging
import re
import time
import unicodedata
from collections import deque
from datetime import datetime, timezone
from typing import Deque, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from models_requests import MissingRequest

logger = logging.getLogger(__name__)

_MAX_NOTIFS_PER_HOUR = 20  # garde-fou contre quelqu'un qui tape n'importe quoi en boucle
_notif_times: Deque[float] = deque()


def normalize(q: str) -> str:
    s = unicodedata.normalize("NFKD", q or "").encode("ascii", "ignore").decode().lower()
    return " ".join(re.sub(r"[^a-z0-9 ]+", " ", s).split())


def _may_notify() -> bool:
    now = time.monotonic()
    while _notif_times and _notif_times[0] < now - 3600:
        _notif_times.popleft()
    if len(_notif_times) >= _MAX_NOTIFS_PER_HOUR:
        return False
    _notif_times.append(now)
    return True


async def _notify(text: str) -> None:
    try:
        from bot.client import bot

        if not bot.is_connected:
            return
        for admin_id in settings.TELEGRAM_ADMIN_IDS:
            try:
                await bot.send_message(admin_id, text)
            except Exception:  # noqa: BLE001 — un admin injoignable ne bloque pas les autres
                logger.debug("notification demande : envoi impossible à %s", admin_id)
    except Exception:  # noqa: BLE001
        logger.debug("notification demande : bot indisponible", exc_info=True)


async def record(db: AsyncSession, query: str, source: str, via: Optional[str] = None, extra: str = "") -> None:
    """À appeler quand une recherche ne renvoie aucun résultat."""
    try:
        raw = " ".join((query or "").split())
        norm = normalize(raw)
        if len(norm) < 3 or len(norm) > 80:
            return
        now = datetime.now(timezone.utc)
        row = (await db.execute(select(MissingRequest).where(MissingRequest.query_norm == norm))).scalar_one_or_none()
        # Recherches du site : comptées en silence (visibles dans /demandes). L'admin est prévenu quand
        # quelqu'un clique « Faire la demande » sur une fiche TMDB (services/media_requests.py).
        notify_here = source != "site"
        announce = False
        if row is None:
            db.add(MissingRequest(query=raw[:120], query_norm=norm, source=source, via=via, count=1, first_at=now, last_at=now))
            announce = notify_here
        else:
            if row.tmdb_id is None:  # une demande liée à TMDB compte ses inscrits, pas les recherches tapées
                row.count += 1
            row.last_at = now
            if row.status != "open":  # ajouté ou refusé, mais on le redemande sans rien trouver : on rouvre
                row.status = "open"
                announce = notify_here
        await db.commit()
        if announce and _may_notify():
            origin = "l'API" + (f" (clé « {via} »)" if via else "") if source == "api" else "le site / l'appli"
            asyncio.create_task(
                _notify(
                    f"🔎 Recherche sans résultat sur {origin}\n« {raw[:80]} »\n"
                    + (f"{extra[:500]}\n" if extra else "")
                    + "\n"
                    "Voir la liste : /demandes · Ajouter : /animes ou /movie · Quand c'est fait : /demandefait <n°>"
                )
            )
    except Exception:  # noqa: BLE001
        logger.exception("enregistrement d'une demande impossible")
        try:
            await db.rollback()
        except Exception:  # noqa: BLE001
            pass
