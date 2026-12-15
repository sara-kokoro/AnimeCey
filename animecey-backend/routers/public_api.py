"""API privée MagiStream (/api/v1) : catalogue, fiches et épisodes, accessible avec une clé d'API.

Lecture seule : métadonnées du catalogue + lien de lecture d'un épisode (/episodes/{id}/stream).
L'envoi de fichiers dans Telegram (/deliver) est réservé aux clés autorisées (/apifichiers dans le bot)
et aux fichiers hébergés par MagiStream.
"""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel
from sqlalchemy import String, cast, distinct, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from database import get_db
from models import Anime, AnimeStatus, AnimeType, Episode, LanguageEnum
from models_catalog import AnimeSeason
from models_apikeys import ApiKey
from routers.animes import GENRE_FRAGMENTS, _enrich_animes
from routers.episodes import _ensure_channel_msg, _public_base
from schemas import EpisodePublic
from models_channels import ApiKeyChannel, ChannelFile, ChannelSource
from services import byse, channel_relay, channel_search, missing_requests, search_fuzzy
from services.channel_match import build_query
from services.apikeys import base_url, check_daily_quota, require_api_key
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
        "can_deliver": key.can_deliver,
        "extended_search": key.channel_search,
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
    key: ApiKey = Depends(require_api_key),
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
    if total == 0 and q and page == 1 and not (type or status or genre or year):
        await missing_requests.record(db, q, "api", via=key.name)  # prévient les admins : titre à ajouter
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
    names = {
        r.season_number: (r.custom_name or r.label)
        for r in (await db.execute(select(AnimeSeason).where(AnimeSeason.anime_id == anime_id))).scalars().all()
    }
    fiche["seasons"] = [
        {
            "season_number": s,
            "name": names.get(s),  # ex. « East Blue », « Film 14 » (null si inconnu)
            "episodes_count": n,
            "languages": sorted(str(v) for v in (langs or []) if v),
        }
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


class DeliverBody(BaseModel):
    chat_id: int  # utilisateur, groupe ou canal Telegram où @AnimeCey_Bot peut écrire


@router.post("/episodes/{episode_id}/deliver")
async def deliver_episode(
    episode_id: int,
    body: DeliverBody,
    key: ApiKey = Depends(require_api_key),
    db: AsyncSession = Depends(get_db),
):
    """Envoie le fichier d'un épisode, depuis le canal de stockage MagiStream, dans une conversation Telegram.

    Réservé : (1) aux clés autorisées par l'admin (/apifichiers), (2) aux fichiers hébergés par MagiStream
    (servcey1). Les sources externes (tmcooper) ne sont jamais envoyées.
    """
    if not key.can_deliver:
        raise HTTPException(403, "Cette clé n'a pas l'autorisation d'envoyer des fichiers")

    ep = (await db.execute(select(Episode).where(Episode.id == episode_id))).scalar_one_or_none()
    if ep is None:
        raise HTTPException(404, "Épisode introuvable")
    anime = (await db.execute(select(Anime).where(Anime.id == ep.anime_id))).scalar_one_or_none()
    # Tout fichier hébergé par MagiStream est envoyable (le réglage /dl du site ne s'applique pas ici).
    if not (ep.servcey1_available and ep.servcey1_file_id):
        raise HTTPException(403, "Ce fichier n'est pas disponible à l'envoi")

    if not check_daily_quota(key.id, settings.API_DELIVER_PER_DAY):
        raise HTTPException(429, f"Quota atteint : {settings.API_DELIVER_PER_DAY} envois par jour pour cette clé",
                            headers={"Retry-After": "3600"})

    from bot.client import bot
    if not bot.is_connected:
        raise HTTPException(503, "Le bot Telegram n'est pas disponible pour le moment")
    msg_id = await _ensure_channel_msg(ep, db)
    if not msg_id:
        raise HTTPException(404, "Fichier introuvable dans le canal de stockage")

    lang = ep.language.value if hasattr(ep.language, "value") else str(ep.language)
    caption = f"{anime.title if anime else 'Épisode'} · S{ep.season_number} E{ep.episode_number} · {lang}"[:1000]
    try:
        sent = await bot.copy_message(
            chat_id=body.chat_id, from_chat_id=settings.TELEGRAM_CHANNEL_ID, message_id=msg_id, caption=caption
        )
    except Exception as exc:  # noqa: BLE001
        from pyrogram.errors import FloodWait
        if isinstance(exc, FloodWait):
            raise HTTPException(429, "Telegram demande de patienter", headers={"Retry-After": str(int(getattr(exc, "value", 30)))})
        name = type(exc).__name__
        if name in {"PeerIdInvalid", "UserIsBlocked", "ChatWriteForbidden", "ChatAdminRequired", "UserDeactivated",
                    "InputUserDeactivated", "ChannelInvalid", "ChannelPrivate", "UserNotParticipant", "BotMethodInvalid"}:
            raise HTTPException(
                422,
                "@AnimeCey_Bot ne peut pas écrire dans cette conversation : le destinataire doit d'abord démarrer "
                "@AnimeCey_Bot (ou l'ajouter comme administrateur du groupe ou du canal).",
            )
        raise HTTPException(502, "Envoi Telegram impossible pour le moment")
    return {"ok": True, "episode_id": ep.id, "chat_id": body.chat_id, "message_id": getattr(sent, "id", None)}


# ════════════════════════════════════════════════════════════════════════════
#  Recherche intelligente : catalogue MagiStream, puis canaux Telegram (si la clé y a droit)
# ════════════════════════════════════════════════════════════════════════════

def _file_out(f: ChannelFile, sc, category: str) -> dict:
    """Un fichier de canal, sans jamais révéler le nom ni l'identifiant du canal."""
    return {
        "id": f.id,
        "title": f.title,
        "season": f.season,
        "episode": f.episode,
        "episode_end": f.episode_end,
        "year": f.year,
        "kind": f.kind,
        "language": f.language,
        "languages": [x for x in (f.languages or "").split(",") if x],
        "quality": f.quality,
        "size": f.size,
        "file_name": f.file_name,
        "score": sc.score,
        "exact": sc.exact,
        "language_match": sc.lang_ok,
        "note": sc.note,
        "deliverable": True,
    }


@router.get("/search")
async def smart_search(
    q: str = Query(..., min_length=1, max_length=120, description="Ce que l'utilisateur demande, tel qu'il l'écrit"),
    type: str = Query("auto", pattern="^(auto|anime|film|serie)$", description="Type de contenu : choisit les canaux à fouiller"),
    season: Optional[int] = Query(None, ge=0, le=1000),
    episode: Optional[int] = Query(None, ge=0, le=100000),
    language: Optional[str] = Query(None, pattern="^(?i:VF|VOSTFR|VO|MULTI)$"),
    limit: int = Query(10, ge=1, le=30),
    key: ApiKey = Depends(require_api_key),
    db: AsyncSession = Depends(get_db),
):
    """Cherche d'abord dans le catalogue MagiStream, puis (clés autorisées) dans les canaux Telegram.

    La demande peut être écrite librement : « narcos saison 3 episode 4 vf », « Oppenheimer 2023 », « atack on titan s4e1 ».
    Si rien d'exact n'est trouvé, les admins sont prévenus dans le bot et la réponse contient des suggestions.
    """
    query = build_query(q, season=season, episode=episode, lang=language)
    title_text = query.title_norm or q
    searched: list[str] = []

    # 1) notre propre catalogue
    searched.append("catalogue")
    ids = await search_fuzzy.ranked_anime_ids(db, title_text)
    catalogue: list[dict] = []
    episodes: list[dict] = []
    catalogue_exact = False
    if ids:
        animes = (await db.execute(select(Anime).where(Anime.id.in_(ids[:limit])))).scalars().all()
        order = {i: n for n, i in enumerate(ids)}
        animes = sorted(animes, key=lambda a: order.get(a.id, 0))
        catalogue = await _enrich_animes(db, list(animes))
        if query.episode is None and query.season is None:
            catalogue_exact = True
        else:
            conds = [Episode.anime_id == animes[0].id]
            if query.season is not None:
                conds.append(Episode.season_number == query.season)
            if query.episode is not None:
                conds.append(Episode.episode_number == query.episode)
            if query.lang in ("VF", "VOSTFR"):
                try:
                    conds.append(Episode.language == LanguageEnum(query.lang))
                except ValueError:
                    pass
            eps = (await db.execute(select(Episode).where(*conds).order_by(Episode.language).limit(10))).scalars().all()
            episodes = [_episode_out(e) for e in eps]
            catalogue_exact = bool(episodes)

    if catalogue_exact:
        return {
            "query": q, "source": "catalogue", "exact": True, "catalogue": catalogue, "episodes": episodes,
            "files": [], "suggestions": [], "available": [], "reported": False,
        }

    # 2) canaux Telegram (seulement si la clé y a droit)
    files: list[dict] = []
    suggestions: list[str] = []
    available: list[dict] = []
    exact = False
    if key.channel_search:
        out = await channel_search.search(db, key, q, media_type=type, season=season, episode=episode, lang=language, limit=limit)
        searched += out.searched
        exact = out.exact
        files = [_file_out(f, sc, cat) for f, sc, cat in out.hits]
        suggestions = out.suggestions
        available = [{"season": s_, "episode": e_} for s_, e_ in out.available]

    # 3) rien d'exact nulle part : on prévient les admins (ils ajouteront le contenu avec /animes, /movie...)
    reported = False
    if not exact:
        extra_bits = []
        if key.channel_search:
            extra_bits.append("Canaux fouillés : " + (", ".join(c for c in searched if c != "catalogue") or "aucun canal autorisé pour cette clé"))
        if suggestions:
            extra_bits.append("Titres proches : " + ", ".join(suggestions[:3]))
        if available:
            extra_bits.append(f"Épisodes disponibles pour ce titre : {len(available)}")
        await missing_requests.record(db, q, "api", via=key.name, extra="\n".join(extra_bits))
        reported = True

    return {
        "query": q,
        "source": "files" if files and exact else None,
        "exact": exact,
        "catalogue": catalogue,        # titre trouvé dans le catalogue mais pas l'épisode demandé : à titre d'information
        "episodes": episodes,
        "files": files,
        "suggestions": suggestions,
        "available": available,
        "reported": reported,
    }


@router.post("/files/{file_id}/deliver")
async def deliver_channel_file(
    file_id: int,
    body: DeliverBody,
    key: ApiKey = Depends(require_api_key),
    db: AsyncSession = Depends(get_db),
):
    """Envoie un fichier trouvé par /search (files[].id) dans une conversation Telegram.

    Réservé aux clés autorisées à envoyer des fichiers (/apifichiers) ET à lire les canaux (/apicanaux).
    """
    if not key.can_deliver:
        raise HTTPException(403, "Cette clé n'a pas l'autorisation d'envoyer des fichiers")
    if not key.channel_search:
        raise HTTPException(403, "Cette clé n'a pas accès à la recherche dans les canaux")

    row = (
        await db.execute(
            select(ChannelFile, ChannelSource)
            .join(ChannelSource, ChannelSource.id == ChannelFile.channel_id)
            .join(ApiKeyChannel, (ApiKeyChannel.channel_id == ChannelSource.id) & (ApiKeyChannel.api_key_id == key.id))
            .where(ChannelFile.id == file_id, ChannelSource.enabled.is_(True))
        )
    ).first()
    if row is None:
        raise HTTPException(404, "Fichier introuvable")
    f, chan = row

    if not check_daily_quota(key.id, settings.API_DELIVER_PER_DAY):
        raise HTTPException(429, f"Quota atteint : {settings.API_DELIVER_PER_DAY} envois par jour pour cette clé",
                            headers={"Retry-After": "3600"})

    bits = [f.title or "Fichier"]
    if f.season is not None and f.episode is not None:
        bits.append(f"S{f.season} E{f.episode}")
    elif f.episode is not None:
        bits.append(f"E{f.episode}")
    if f.language:
        bits.append(f.language)
    try:
        sent_id = await channel_relay.deliver(chan.tg_chat_id, f.message_id, body.chat_id, " · ".join(bits))
    except channel_relay.RelayError as exc:
        raise HTTPException(exc.status, exc.detail)
    return {"ok": True, "file_id": f.id, "chat_id": body.chat_id, "message_id": sent_id}
