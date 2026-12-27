"""TMDB API service with caching in the ``tmdb_cache`` table."""

from __future__ import annotations

import json
import logging
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from models import TmdbCache

logger = logging.getLogger(__name__)

CACHE_SEARCH_TTL = timedelta(hours=24)
CACHE_DETAILS_TTL = timedelta(days=7)


async def _get_cache(db: AsyncSession, key: str, ttl: timedelta):
    result = await db.execute(select(TmdbCache).where(TmdbCache.cache_key == key))
    entry = result.scalar_one_or_none()
    if entry is None:
        return None
    if datetime.now(timezone.utc) - entry.cached_at.replace(tzinfo=timezone.utc) > ttl:
        await db.execute(delete(TmdbCache).where(TmdbCache.id == entry.id))
        await db.commit()
        return None
    return json.loads(entry.data_json)


async def _set_cache(db: AsyncSession, key: str, data):
    result = await db.execute(select(TmdbCache).where(TmdbCache.cache_key == key))
    entry = result.scalar_one_or_none()
    payload = json.dumps(data, ensure_ascii=False)
    if entry:
        entry.data_json = payload
        entry.cached_at = datetime.now(timezone.utc)
    else:
        db.add(TmdbCache(cache_key=key, data_json=payload, cached_at=datetime.now(timezone.utc)))
    try:
        await db.commit()
    except Exception:  # noqa: BLE001 — une autre requête a écrit la même clé en même temps : sans gravité
        await db.rollback()


async def search(query: str, db: AsyncSession, language: str = "fr-FR") -> list[dict]:
    cache_key = f"tmdb:search:{query}:{language}"
    cached = await _get_cache(db, cache_key, CACHE_SEARCH_TTL)
    if cached is not None:
        return cached

    url = f"{settings.TMDB_BASE_URL}/search/multi"
    params = {"api_key": settings.TMDB_API_KEY, "query": query, "language": language}
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.get(url, params=params)
        resp.raise_for_status()
        data = resp.json()

    results = [
        r for r in data.get("results", []) if r.get("media_type") in ("tv", "movie")
    ]
    await _set_cache(db, cache_key, results)
    return results


IMG_LANGS = "fr,en,ja,null"  # langues demandées pour les logos / backdrops
_LOGO_LANG_ORDER = ("fr", "en", "ja")


def pick_logo_item(images: dict | None) -> dict | None:
    """Chemin TMDB du meilleur logo : français, sinon anglais, sinon japonais, sinon n'importe lequel.

    À langue égale : meilleure note, puis plus de votes, puis plus grand. Les PNG passent avant les SVG
    (les SVG ne sont pas redimensionnés par le CDN de TMDB).
    """
    logos = [l for l in (images or {}).get("logos") or [] if l.get("file_path")]
    if not logos:
        return None

    def rank(l: dict):
        lang = l.get("iso_639_1")
        lang_rank = _LOGO_LANG_ORDER.index(lang) if lang in _LOGO_LANG_ORDER else len(_LOGO_LANG_ORDER)
        is_svg = str(l["file_path"]).lower().endswith(".svg")
        return (is_svg, lang_rank, -(l.get("vote_average") or 0), -(l.get("vote_count") or 0), -(l.get("width") or 0))

    return min(logos, key=rank)


def pick_backdrop(images: dict | None) -> str | None:
    """Meilleur backdrop SANS texte (langue nulle) : les affiches avec titre incrusté font de mauvaises vignettes."""
    backs = [b for b in (images or {}).get("backdrops") or [] if b.get("file_path")]
    clean = [b for b in backs if not b.get("iso_639_1")] or backs
    if not clean:
        return None
    return max(clean, key=lambda b: ((b.get("vote_average") or 0), (b.get("vote_count") or 0), (b.get("width") or 0)))["file_path"]


async def get_details(tmdb_id: int, media_type: str, db: AsyncSession, language: str = "fr-FR") -> dict:
    # v2 : les détails contiennent désormais logo_path / best_backdrop_path (images demandées dans le même appel)
    cache_key = f"tmdb:details:v2:{media_type}:{tmdb_id}:{language}"
    cached = await _get_cache(db, cache_key, CACHE_DETAILS_TTL)
    if cached is not None:
        return cached

    base = settings.TMDB_BASE_URL
    api_key = settings.TMDB_API_KEY
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.get(
            f"{base}/{media_type}/{tmdb_id}",
            params={
                "api_key": api_key,
                "language": language,
                "append_to_response": "images",  # logos + backdrops dans le MÊME appel : aucun appel de plus
                "include_image_language": IMG_LANGS,
            },
        )
        resp.raise_for_status()
        details = resp.json()
        images = details.pop("images", None)
        logo = pick_logo_item(images)
        details["logo_path"] = logo["file_path"] if logo else None
        details["logo_lang"] = (logo or {}).get("iso_639_1") or "sans texte"
        details["best_backdrop_path"] = pick_backdrop(images)

        videos_resp = await client.get(
            f"{base}/{media_type}/{tmdb_id}/videos",
            params={"api_key": api_key, "language": language},
        )
        if videos_resp.is_success:
            videos = videos_resp.json().get("results", [])
            trailer = next(
                (v for v in videos if v.get("type") == "Trailer" and v.get("site") == "YouTube"),
                None,
            )
            if trailer:
                details["trailer_url"] = f"https://www.youtube.com/embed/{trailer['key']}"

    await _set_cache(db, cache_key, details)
    return details


async def get_poster_path(tmdb_id: int, media_type: str, db: AsyncSession) -> str | None:
    """Affiche TMDB (celle de la fiche française)."""
    details = await get_details(tmdb_id, media_type, db)
    return (details or {}).get("poster_path")


async def get_season(tmdb_id: int, season_number: int, db: AsyncSession, language: str = "fr-FR") -> dict:
    """Détail d'une saison TMDB : liste des épisodes (titre, vignette, résumé)."""
    cache_key = f"tmdb:season:{tmdb_id}:{season_number}:{language}"
    cached = await _get_cache(db, cache_key, CACHE_DETAILS_TTL)
    if cached is not None:
        return cached
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.get(
            f"{settings.TMDB_BASE_URL}/tv/{tmdb_id}/season/{season_number}",
            params={"api_key": settings.TMDB_API_KEY, "language": language},
        )
        resp.raise_for_status()
        data = resp.json()
    await _set_cache(db, cache_key, data)
    return data


async def get_credits(tmdb_id: int, media_type: str, db: AsyncSession, language: str = "fr-FR") -> dict:
    """{"cast": [{name, role, image}], "crew": [{name, role, image}]} d'un film ou d'une série."""
    cache_key = f"tmdb:credits:{media_type}:{tmdb_id}:{language}"
    cached = await _get_cache(db, cache_key, CACHE_DETAILS_TTL)
    if cached is not None:
        return cached
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.get(
            f"{settings.TMDB_BASE_URL}/{media_type}/{tmdb_id}/credits",
            params={"api_key": settings.TMDB_API_KEY, "language": language},
        )
        resp.raise_for_status()
        data = resp.json()

    def img(path: str | None) -> str | None:
        return f"https://image.tmdb.org/t/p/w185{path}" if path else None

    cast = [
        {"name": c["name"], "role": c.get("character") or None, "image": img(c.get("profile_path"))}
        for c in (data.get("cast") or [])[:14]
        if c.get("name")
    ]
    wanted = ("Director", "Creator", "Writer", "Screenplay", "Producer", "Executive Producer", "Original Music Composer")
    crew, seen = [], set()
    for c in data.get("crew") or []:
        if c.get("job") in wanted and c.get("name") and (c["name"], c["job"]) not in seen:
            seen.add((c["name"], c["job"]))
            crew.append({"name": c["name"], "role": c["job"], "image": img(c.get("profile_path"))})
    crew.sort(key=lambda c: wanted.index(c["role"]))
    result = {"cast": cast, "crew": crew[:10]}
    if cast or crew:
        await _set_cache(db, cache_key, result)
    return result


async def get_similar(tmdb_id: int, media_type: str, db: AsyncSession, language: str = "fr-FR") -> list[dict]:
    """Titres que TMDB recommande pour celui-ci (liste brute de résultats TMDB)."""
    cache_key = f"tmdb:similar:{media_type}:{tmdb_id}:{language}"
    cached = await _get_cache(db, cache_key, CACHE_DETAILS_TTL)
    if cached is not None:
        return cached
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.get(
            f"{settings.TMDB_BASE_URL}/{media_type}/{tmdb_id}/recommendations",
            params={"api_key": settings.TMDB_API_KEY, "language": language},
        )
        resp.raise_for_status()
        results = resp.json().get("results") or []
    await _set_cache(db, cache_key, results)
    return results
