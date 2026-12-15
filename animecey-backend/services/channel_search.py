"""Recherche en cascade dans les canaux Telegram autorisés pour une clé d'API.

Ordre (modifiable ici) : pour un film -> canaux film, kdrama, cartoon ; pour un animé -> mainstream animes,
animes, animés film. On s'arrête au premier canal qui a le titre exact ; sinon on continue au suivant et,
à la fin, on renvoie le meilleur du reste (résultats « proches »), des suggestions et les épisodes disponibles.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from models_apikeys import ApiKey
from models_channels import ApiKeyChannel, ChannelFile, ChannelSource
from services.channel_match import Candidate, Query, Scored, build_query, rank

# catégorie de canal -> libellé affiché dans le bot
CATEGORIES: dict[str, str] = {
    "film": "🎬 Films",
    "kdrama": "🇰🇷 Kdrama",
    "cartoon": "🧸 Cartoons",
    "serie": "📺 Séries",
    "anime_mainstream": "🔥 Animes mainstream",
    "anime": "🍥 Animes",
    "anime_film": "🎞 Animés film",
    "autre": "📁 Autre",
}

# type demandé -> catégories à fouiller, dans l'ordre
CASCADES: dict[str, list[str]] = {
    "film": ["film", "kdrama", "cartoon"],
    "anime": ["anime_mainstream", "anime", "anime_film"],
    "serie": ["serie", "kdrama", "cartoon"],
}

_MAX_ROWS = 2500


@dataclass
class Outcome:
    hits: list[tuple[ChannelFile, Scored, str]] = field(default_factory=list)   # (fichier, note, catégorie)
    exact: bool = False
    suggestions: list[str] = field(default_factory=list)
    available: list[tuple[int | None, int | None]] = field(default_factory=list)
    searched: list[str] = field(default_factory=list)       # catégories réellement fouillées
    query: Query | None = None


def order_for(media_type: str, q: Query) -> list[str]:
    if media_type in CASCADES:
        return list(CASCADES[media_type])
    # auto : un film (mot « film » ou année sans épisode) commence par les films, le reste par les animés
    first = ["film", "anime", "serie"] if q.movie else ["anime", "serie", "film"]
    out: list[str] = []
    for kind in first:
        for cat in CASCADES[kind]:
            if cat not in out:
                out.append(cat)
    out.append("autre")
    return out


async def allowed_channels(db: AsyncSession, key: ApiKey) -> list[ChannelSource]:
    rows = (
        await db.execute(
            select(ChannelSource)
            .join(ApiKeyChannel, ApiKeyChannel.channel_id == ChannelSource.id)
            .where(ApiKeyChannel.api_key_id == key.id, ChannelSource.enabled.is_(True))
            .order_by(ChannelSource.id)
        )
    ).scalars().all()
    return list(rows)


def _candidate(f: ChannelFile) -> Candidate:
    return Candidate(
        id=f.id, title_norm=f.title_norm or "", search_text=f.search_text or "", season=f.season, episode=f.episode,
        episode_end=f.episode_end, year=f.year, kind=f.kind, language=f.language, languages=f.languages,
        quality=f.quality, message_id=f.message_id,
    )


async def _load(db: AsyncSession, channel_ids: list[int], q: Query) -> list[ChannelFile]:
    """Pré-filtre en SQL : d'abord tous les mots, puis (si peu de résultats) le début de chaque mot (fautes de frappe)."""
    tokens = [t for t in q.tokens if t]
    if not tokens:
        return []
    base = [ChannelFile.channel_id.in_(channel_ids)]
    strict = and_(*[ChannelFile.search_text.ilike(f"%{t}%") for t in tokens])
    rows = (await db.execute(select(ChannelFile).where(*base, strict).order_by(ChannelFile.message_id.desc()).limit(_MAX_ROWS))).scalars().all()
    if len(rows) >= 5:
        return list(rows)
    prefixes = [t[:4] if len(t) >= 5 else t for t in tokens if len(t) >= 3] or tokens
    loose = or_(*[ChannelFile.search_text.ilike(f"%{p}%") for p in prefixes])
    more = (await db.execute(select(ChannelFile).where(*base, loose).order_by(ChannelFile.message_id.desc()).limit(_MAX_ROWS))).scalars().all()
    return list(more)


async def search(
    db: AsyncSession, key: ApiKey, text: str, media_type: str = "auto", season: int | None = None,
    episode: int | None = None, lang: str | None = None, limit: int = 10,
) -> Outcome:
    q = build_query(text, season=season, episode=episode, lang=lang)
    out = Outcome(query=q)
    chans = await allowed_channels(db, key)
    if not chans:
        return out
    by_cat: dict[str, list[ChannelSource]] = {}
    for c in chans:
        by_cat.setdefault(c.category, []).append(c)

    near: list[tuple[ChannelFile, Scored, str]] = []
    seen_sugg: list[str] = []
    for cat in order_for(media_type, q):
        group = by_cat.get(cat)
        if not group:
            continue
        out.searched.append(cat)
        files = await _load(db, [c.id for c in group], q)
        if not files:
            continue
        by_id = {f.id: f for f in files}
        titles = {f.id: (f.title or f.title_norm) for f in files}
        ranking = rank(q, [_candidate(f) for f in files], titles, limit)
        mapped = [(by_id[c.id], sc, cat) for c, sc in ranking.hits]
        if ranking.exact:
            out.hits, out.exact = mapped, True
            out.available = ranking.available
            return out
        near.extend(mapped)
        for t in ranking.suggestions:
            if t not in seen_sugg:
                seen_sugg.append(t)
        out.available = sorted(set(out.available) | set(ranking.available), key=lambda se: (se[0] or 0, se[1] or 0))
    near.sort(key=lambda x: (-x[1].score, -x[0].message_id))
    out.hits = near[:limit]
    out.suggestions = seen_sugg[:5]
    return out
