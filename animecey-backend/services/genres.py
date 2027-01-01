"""Genres des titres : AniList (puis MyAnimeList) pour les animés, IMDb via OMDb pour les films et séries.

Ordre pour un animé  : AniList -> MyAnimeList (Jikan) -> on garde ce qu'il y avait (TMDB).
Ordre pour un film/série : IMDb (OMDb, clé OMDB_API_KEY) -> on garde ce qu'il y avait (TMDB).
Les noms anglais sont traduits en français pour rester cohérents avec les filtres du site.
"""
from __future__ import annotations

import logging
import re

import httpx

from config import settings

logger = logging.getLogger(__name__)

FR = {
    "action": "Action", "adventure": "Aventure", "comedy": "Comédie", "drama": "Drame", "ecchi": "Ecchi",
    "fantasy": "Fantastique", "horror": "Horreur", "mahou shoujo": "Magical Girl", "mecha": "Mecha",
    "music": "Musique", "musical": "Comédie musicale", "mystery": "Mystère", "psychological": "Psychologique",
    "romance": "Romance", "sci-fi": "Science-fiction", "slice of life": "Tranche de vie", "sports": "Sport",
    "sport": "Sport", "supernatural": "Surnaturel", "thriller": "Thriller", "suspense": "Suspense",
    "gourmet": "Gastronomie", "avant garde": "Avant-garde", "award winning": "Primé", "boys love": "Boys Love",
    "girls love": "Girls Love", "hentai": "Hentai", "erotica": "Érotique", "crime": "Crime",
    "documentary": "Documentaire", "family": "Famille", "history": "Histoire", "war": "Guerre", "western": "Western",
    "biography": "Biographie", "film-noir": "Film noir", "reality-tv": "Télé-réalité", "talk-show": "Talk-show",
    "news": "Actualités", "animation": "Animation", "short": "Court métrage", "game-show": "Jeu télévisé",
}


def to_fr(names) -> list[str]:
    out: list[str] = []
    for n in names or []:
        fr = FR.get(str(n).strip().lower(), str(n).strip())
        if fr and fr not in out:
            out.append(fr)
    return out


def _clean(title: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[\(\[].*?[\)\]]", " ", title or "")).strip()


async def anilist(anilist_id: int | None, title: str) -> list[str] | None:
    q = "query($id:Int,$s:String){Media(id:$id,search:$s,type:ANIME){genres}}"
    variables = {"id": anilist_id} if anilist_id else {"s": _clean(title)}
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post("https://graphql.anilist.co", json={"query": q, "variables": variables})
    media = ((r.json() or {}).get("data") or {}).get("Media") if r.is_success else None
    return to_fr(media.get("genres")) if media and media.get("genres") else None


async def mal(title: str) -> list[str] | None:
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.get("https://api.jikan.moe/v4/anime", params={"q": _clean(title), "limit": 1, "sfw": "true"})
    items = (r.json() or {}).get("data") if r.is_success else None
    if not items:
        return None
    names = [g["name"] for g in items[0].get("genres", []) if g.get("name")]
    return to_fr(names) or None


async def imdb(title: str, year: int | None, is_series: bool) -> list[str] | None:
    if not settings.OMDB_API_KEY:
        return None
    params = {"apikey": settings.OMDB_API_KEY, "t": _clean(title), "type": "series" if is_series else "movie"}
    if year:
        params["y"] = str(year)
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.get("https://www.omdbapi.com/", params=params)
    data = r.json() if r.is_success else {}
    if data.get("Response") != "True" or not data.get("Genre") or data["Genre"] == "N/A":
        return None
    return to_fr(g.strip() for g in data["Genre"].split(","))


async def for_title(anime) -> tuple[list[str], str] | None:
    """(genres, source) pour un titre, ou None si aucune source n'a répondu (on garde les genres actuels)."""
    try:
        if (anime.category or "anime") == "anime":
            found = await anilist(anime.anilist_id, anime.title) or (anime.title_jp and await anilist(None, anime.title_jp))
            if found:
                return found, "anilist"
            found = await mal(anime.title) or (anime.title_jp and await mal(anime.title_jp))
            return (found, "mal") if found else None
        found = await imdb(anime.title, anime.year, str(getattr(anime.type, "value", anime.type)) == "serie")
        return (found, "imdb") if found else None
    except Exception:  # noqa: BLE001 — une source en panne ne bloque pas les autres titres
        logger.warning("genres introuvables pour %s", anime.title, exc_info=True)
        return None
