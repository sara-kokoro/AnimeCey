"""API privée MagiStream (/api/v1) : catalogue, fiches et épisodes, accessible avec une clé d'API.

Lecture seule : métadonnées du catalogue + lien de lecture d'un épisode (/episodes/{id}/stream).
Aucun lien de téléchargement n'est exposé.
"""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from sqlalchemy import String, cast, distinct, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import Anime, AnimeStatus, AnimeType, Episode, LanguageEnum
from models_apikeys import ApiKey
from routers.animes import GENRE_FRAGMENTS, _enrich_animes
from routers.episodes import _public_base
from schemas import EpisodePublic
from services import byse
from services.apikeys import base_url, require_api_key
from services.stream_token import make_token

# Toutes les routes de ce routeur exigent une clé valide.
router = APIRouter(dependencies=[Depends(require_api_key)])

_SORTS = {
    "recent": lambda: Anime.created_at.desc(),
    "score": lambda: Anime.score.desc(),
    "year": lambda: Anime.year.desc().nulls_last(),
    "title": lambda: Anime.title.asc(),
}


def _episode_out(ep: Episode) -> dict:
    d = EpisodePublic.model_validate(ep).model_dump()
    d["overview"] = ep.overview  # résumé de l'épisode (peut être null)
    return d


def _page(items: list, total: int, page: int, limit: int) -> dict:
    return {"data": items, "page": page, "limit": limit, "total": total, "has_more": page * limit < total}


@router.get("/me")
async def me(key: ApiKey = Depends(require_api_key)):
    """Informations sur la clé utilisée."""
    return {
        "name": key.name,
        "prefix": key.prefix,
        "base_url": base_url(key.server_url),
        "rate_limit_per_min": key.rate_limit_per_min,
        "expires_at": key.expires_at,
    }


@router.get("/genres")
async def genres():
    return {"data": sorted(GENRE_FRAGMENTS.keys())}


@router.get("/animes")
async def list_animes(
    q: Optional[str] = Query(None, min_length=1, max_length=100, description="Recherche dans le titre"),
    category: Optional[str] = Query(None, pattern="^(anime|live)$"),
    type: Optional[AnimeType] = None,
    status: Optional[AnimeStatus] = None,
    genre: Optional[str] = Query(None, max_length=40),
    year: Optional[int] = Query(None, ge=1900, le=2100),
    sort: str = Query("recent", pattern="^(recent|score|year|title)$"),
    page: int = Query(1, ge=1, le=10_000),
    limit: int = Query(20, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
):
    conds = []
    if q:
        like = f"%{q.strip()}%"
        conds.append(or_(Anime.title.ilike(like), Anime.title_jp.ilike(like)))
    if category:
        conds.append(Anime.category == category)
    if type:
        conds.append(Anime.type == type)
    if status:
        conds.append(Anime.status == status)
    if year:
        conds.append(Anime.year == year)
    if genre:
        g = genre.strip().lower()
        frags = GENRE_FRAGMENTS.get(g, [g])
        text = cast(Anime.genres, String)
        conds.append(or_(*[text.ilike(f"%{f}%") for f in frags]))

    total = (await db.execute(select(func.count()).select_from(Anime).where(*conds))).scalar_one()
    rows = (
        await db.execute(
            select(Anime).where(*conds).order_by(_SORTS[sort](), Anime.id.desc())
            .offset((page - 1) * limit).limit(limit)
        )
    ).scalars().all()
    return _page(await _enrich_animes(db, list(rows)), total, page, limit)


@router.get("/animes/{anime_id}")
async def get_anime(anime_id: int, db: AsyncSession = Depends(get_db)):
    """Fiche complète d'un titre, avec le détail des saisons."""
    anime = (await db.execute(select(Anime).where(Anime.id == anime_id))).scalar_one_or_none()
    if anime is None:
        raise HTTPException(404, "Titre introuvable")
    fiche = (await _enrich_animes(db, [anime]))[0]

    season_rows = (
        await db.execute(
            select(
                Episode.season_number,
                func.count(Episode.id),
                func.array_agg(distinct(cast(Episode.language, String))),
            )
            .where(Episode.anime_id == anime_id)
            .group_by(Episode.season_number)
            .order_by(Episode.season_number)
        )
    ).all()
    fiche["seasons"] = [
        {"season_number": s, "episodes_count": n, "languages": sorted(str(v) for v in (langs or []) if v)}
        for s, n, langs in season_rows
    ]
    return fiche


@router.get("/animes/{anime_id}/episodes")
async def list_episodes(
    anime_id: int,
    season: Optional[int] = Query(None, ge=0, le=1000),
    language: Optional[LanguageEnum] = None,
    page: int = Query(1, ge=1, le=10_000),
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
):
    exists = (await db.execute(select(Anime.id).where(Anime.id == anime_id))).first()
    if not exists:
        raise HTTPException(404, "Titre introuvable")
    conds = [Episode.anime_id == anime_id]
    if season is not None:
        conds.append(Episode.season_number == season)
    if language:
        conds.append(Episode.language == language)

    total = (await db.execute(select(func.count()).select_from(Episode).where(*conds))).scalar_one()
    rows = (
        await db.execute(
            select(Episode).where(*conds)
            .order_by(Episode.season_number, Episode.episode_number, Episode.language)
            .offset((page - 1) * limit).limit(limit)
        )
    ).scalars().all()
    return _page([_episode_out(e) for e in rows], total, page, limit)


@router.get("/episodes/{episode_id}")
async def get_episode(episode_id: int, db: AsyncSession = Depends(get_db)):
    ep = (await db.execute(select(Episode).where(Episode.id == episode_id))).scalar_one_or_none()
    if ep is None:
        raise HTTPException(404, "Épisode introuvable")
    return _episode_out(ep)


@router.get("/episodes/{episode_id}/stream")
async def get_stream(
    episode_id: int,
    request: Request,
    response: Response,
    server: Optional[str] = Query(None, pattern="^(servcey[12]|tmcooper)$", description="Forcer un serveur de lecture"),
    key: ApiKey = Depends(require_api_key),
    db: AsyncSession = Depends(get_db),
):
    """Lien de lecture d'un épisode.

    Les liens expirent : à demander au moment de lire, jamais à stocker.
    Pour les vidéos servies par MagiStream, le lien passe par le lien serveur de la clé
    (modifiable depuis le bot avec /apilien).
    """
    ep = (await db.execute(select(Episode).where(Episode.id == episode_id))).scalar_one_or_none()
    if ep is None:
        raise HTTPException(404, "Épisode introuvable")
    response.headers["Cache-Control"] = "no-store"

    def out(url: str, type_: Optional[str], source: str) -> dict:
        return {"episode_id": ep.id, "url": url, "type": type_, "server": source}

    if server in (None, "tmcooper") and ep.stream_url:
        return out(ep.stream_url, ep.stream_type, "tmcooper")
    if server == "tmcooper":
        raise HTTPException(404, "Aucun lien disponible sur ce serveur pour cet épisode")

    if server in (None, "servcey1") and ep.servcey1_available and ep.servcey1_file_id:
        base = (key.server_url or _public_base(request)).rstrip("/")
        return out(f"{base}/api/episodes/{ep.id}/video?t={make_token(ep.id)}", "mp4", "servcey1")

    if server in (None, "servcey2") and ep.servcey2_available and ep.servcey2_file_code:
        try:
            return out(await byse.get_embed_url(ep.servcey2_file_code), "embed", "servcey2")
        except Exception:  # noqa: BLE001 — service externe indisponible
            raise HTTPException(502, "Serveur de lecture momentanément indisponible")

    if ep.stream_url:
        return out(ep.stream_url, ep.stream_type, "tmcooper")
    raise HTTPException(404, "Aucune source de lecture disponible pour cet épisode")
