from __future__ import annotations

import asyncio
import logging
import os
import re
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from fastapi.responses import RedirectResponse, Response, StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from auth import get_client_ip, get_current_user, get_current_user_optional
from config import settings
from database import get_db
from models import Anime, DownloadLog, Episode, EpisodeLike, User
from schemas import EpisodePublic, LikeResponse, StreamResponse
from services import byse, downloads, images, plans, thumbs
from services.stream_token import check_token, make_token

logger = logging.getLogger(__name__)

router = APIRouter()


async def _ensure_channel_msg(ep: Episode, db: AsyncSession):
    """Ensure the episode has a channel message for FileStream.

    If servcey1_msg_id is missing (legacy episode), copy the file to
    the storage channel and save the resulting message ID.
    """
    if ep.servcey1_msg_id:
        return ep.servcey1_msg_id

    if not ep.servcey1_file_id:
        return None

    try:
        from bot.client import bot

        if not bot.is_connected:
            return None

        # Send the file to channel using its file_id
        sent = await bot.send_document(
            chat_id=settings.TELEGRAM_CHANNEL_ID,
            document=ep.servcey1_file_id,
        )
        if sent:
            ep.servcey1_msg_id = sent.id
            await db.commit()
            logger.info("Lazy-forwarded ep %s to channel, msg_id=%s", ep.id, sent.id)
            return sent.id
    except Exception as exc:
        logger.warning("Failed to lazy-forward ep %s to channel: %s", ep.id, exc)

    return None


STREAM_OPEN_TIMEOUT = float(os.getenv("STREAM_OPEN_TIMEOUT", "25"))  # secondes avant d'abandonner l'ouverture d'une vidéo


def _public_base(request: Request) -> str:
    """URL publique du backend. Derrière le proxy, le schéma vu est parfois http:// :
    on force https (sinon le navigateur bloque la vidéo en contenu mixte)."""
    def _public_host(h: str | None) -> str | None:
        h = (h or "").split(",")[0].strip()
        name = h.split(":")[0].lower()
        if not name or name == "localhost" or re.match(r"^(0\.0\.0\.0|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)", name):
            return None  # adresse interne (proxy, conteneur) : inutilisable par le navigateur
        return h

    # L'adresse par laquelle le client est arrivé est forcément joignable : elle prime sur PUBLIC_BASE_URL,
    # qui peut être périmée après un changement d'hébergeur.
    host = _public_host(request.headers.get("x-forwarded-host")) or _public_host(request.headers.get("host"))
    if host:
        return f"https://{host}"
    base = (os.getenv("PUBLIC_BASE_URL") or str(request.base_url)).rstrip("/")
    if base.startswith("http://") and "localhost" not in base and "127.0.0.1" not in base:
        base = "https://" + base[len("http://"):]
    return base


def _parse_range(header: str | None, size: int) -> tuple[int, int | None] | None:
    """'bytes=a-b', 'bytes=a-' ou 'bytes=-n' -> (début, fin|None). None si invalide."""
    if not header:
        return 0, None
    spec = header.replace("bytes=", "").strip().split(",")[0]
    start_s, _, end_s = spec.partition("-")
    try:
        if start_s == "":  # suffixe : les n derniers octets
            n = int(end_s)
            return max(size - n, 0), None
        start = int(start_s)
        end = int(end_s) if end_s else None
    except ValueError:
        return None
    if start >= size or (end is not None and end < start):
        return None
    return start, end


async def _telegram_response(
    ep: Episode, request: Request, db: AsyncSession, download_name: str | None = None
) -> StreamingResponse:
    """Lit le fichier de l'épisode depuis le canal Telegram (MTProto), avec support de Range.

    La lecture est confiée au pool de bots (services/botpool.py) : le bot le moins occupé sert la vidéo,
    et si Telegram le refuse, un autre prend le relais sans couper le spectateur.
    """
    from services import botpool

    if not ep.servcey1_file_id:
        raise HTTPException(status_code=404, detail="Épisode introuvable")

    msg_id = await _ensure_channel_msg(ep, db)
    if not msg_id:
        raise HTTPException(status_code=503, detail="Fichier introuvable dans le canal Telegram")

    try:
        # Délai global : si Telegram ne répond pas, mieux vaut un 503 net tout de suite (le lecteur réessaie)
        # qu'une connexion coupée par l'hébergeur sans réponse exploitable (« Serveur injoignable »).
        handle = await asyncio.wait_for(
            botpool.pool.open_stream(msg_id, request.headers.get("range"), _parse_range),
            timeout=STREAM_OPEN_TIMEOUT,
        )
    except asyncio.TimeoutError:
        logger.error("Telegram n'a pas répondu en %ss pour l'épisode %s", STREAM_OPEN_TIMEOUT, ep.id)
        raise HTTPException(status_code=503, detail="Telegram met trop de temps à répondre, réessaie dans un instant")
    except botpool.RangeError as exc:
        return Response(status_code=416, headers={"Content-Range": f"bytes */{exc.size}"})
    except botpool.MediaMissing:
        raise HTTPException(status_code=404, detail="Fichier non trouvé dans le canal")
    except botpool.PoolUnavailable as exc:
        logger.error("Aucun bot n'a pu lire l'épisode %s : %s", ep.id, exc)
        raise HTTPException(status_code=503, detail=f"Erreur streaming: {exc}")

    mime_type = handle.mime_type
    if not (mime_type or "").startswith("video/"):
        mime_type = "video/mp4"  # un MP4 envoyé comme document arrive parfois en octet-stream
    headers = {
        "Content-Type": mime_type,
        "Content-Length": str(handle.until_bytes - handle.from_bytes + 1),
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, max-age=3600",
    }
    if download_name:  # téléchargement : le navigateur enregistre le fichier au lieu de le lire
        headers["Content-Type"] = "video/mp4"
        headers["Content-Disposition"] = downloads.content_disposition(download_name)
        headers["Cache-Control"] = "private, no-store"
    partial = request.headers.get("range") is not None
    if partial:
        headers["Content-Range"] = f"bytes {handle.from_bytes}-{handle.until_bytes}/{handle.file_size}"
    return StreamingResponse(handle.body, status_code=206 if partial else 200, headers=headers)


@router.get("")
async def list_episodes(
    anime_id: int = Query(...),
    language: str = Query(...),
    season: int = Query(...),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Episode)
        .where(
            Episode.anime_id == anime_id,
            Episode.language == language,
            Episode.season_number == season,
        )
        .order_by(Episode.episode_number)
    )
    episodes = result.scalars().all()
    # Les vignettes tirées de Telegram ne sont plus utilisées : chaque épisode affiche le backdrop du titre
    cover = images.episode_thumb(await db.get(Anime, anime_id))
    out = []
    for ep in episodes:
        item = EpisodePublic.model_validate(ep)
        item.thumbnail_url = cover
        out.append(item)
    return out


_size_cache: dict[int, int] = {}


@router.get("/sizes")
async def episode_sizes(
    ids: str = Query(..., description="identifiants d'épisodes séparés par des virgules (50 maximum)"),
    db: AsyncSession = Depends(get_db),
):
    """Taille des fichiers (octets) pour afficher « 228 Mo » avant un téléchargement.

    Réponse : {"<id>": octets}. Les épisodes dont la taille est inconnue sont absents.
    La taille est lue une seule fois dans Telegram puis gardée en mémoire.
    """
    from services import botpool

    wanted = [int(p) for p in ids.split(",")[:50] if p.strip().isdigit()]
    todo = [i for i in wanted if i not in _size_cache]
    if todo:
        rows = (await db.execute(select(Episode.id, Episode.servcey1_msg_id).where(Episode.id.in_(todo)))).all()
        for eid, msg_id in rows:
            if not msg_id:
                continue
            try:
                size = await botpool.pool.file_size(msg_id)
            except Exception as exc:  # noqa: BLE001
                logger.info("Taille de l'épisode %s indisponible : %s", eid, exc)
                continue
            if size:
                _size_cache[eid] = size
    return {str(i): _size_cache[i] for i in wanted if i in _size_cache}


@router.get("/{episode_id}", response_model=EpisodePublic)
async def get_episode(episode_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Episode).where(Episode.id == episode_id))
    ep = result.scalar_one_or_none()
    if not ep:
        raise HTTPException(status_code=404, detail="Épisode introuvable")
    item = EpisodePublic.model_validate(ep)
    item.thumbnail_url = images.episode_thumb(await db.get(Anime, ep.anime_id))
    return item


async def _downloads_last_day(db: AsyncSession, user_id: int) -> int:
    """Téléchargements du jour : le compteur repart à minuit UTC (comme dans l'App)."""
    since = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    result = await db.execute(
        select(func.count()).select_from(DownloadLog).where(
            DownloadLog.user_id == user_id, DownloadLog.created_at >= since
        )
    )
    return int(result.scalar_one())


def _limit_text(limit: int) -> str:
    return f"Limite atteinte : {limit} téléchargements par jour. Le compteur repart à minuit (UTC)."


async def _downloadable(episode_id: int, db: AsyncSession) -> tuple[Episode, Anime]:
    """L'épisode et son titre, si le téléchargement est autorisé (/dl dans le bot) et le fichier sur Telegram."""
    ep = await db.get(Episode, episode_id)
    if not ep:
        raise HTTPException(status_code=404, detail="Épisode introuvable")
    anime = await db.get(Anime, ep.anime_id)
    if not anime or not (settings.DOWNLOADS_FOR_ALL or anime.downloadable) or not (ep.servcey1_available and ep.servcey1_file_id):
        raise HTTPException(status_code=403, detail="Le téléchargement n'est pas disponible pour cet épisode")
    return ep, anime


@router.get("/{episode_id}/download-info")
async def download_info(
    episode_id: int,
    user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
):
    """Le bouton « Télécharger » ne s'affiche que si downloadable vaut true."""
    ep = await db.get(Episode, episode_id)
    if not ep:
        raise HTTPException(status_code=404, detail="Épisode introuvable")
    anime = await db.get(Anime, ep.anime_id)
    ok = bool(anime and (settings.DOWNLOADS_FOR_ALL or anime.downloadable) and ep.servcey1_available and ep.servcey1_file_id)
    lim = plans.user_limits(user) if user else plans.limits_for("free")
    daily = lim.downloads_per_day  # None = illimité (plan Mage)
    remaining = None
    if ok and user and daily is not None:
        remaining = max(0, daily - await _downloads_last_day(db, user.id))
    return {
        "downloadable": ok,
        "daily_limit": daily,
        "remaining": remaining,
        "wait_seconds": downloads.WAIT_SECONDS if lim.wait_for_ad else 0,
        "speed": lim.speed,
        "plan": plans.user_plan(user) if user else "free",
    }


@router.post("/{episode_id}/download-ticket")
async def download_ticket(
    episode_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Compte obligatoire. Donne un ticket utilisable après le délai d'attente (pendant lequel s'affiche la pub)."""
    await _downloadable(episode_id, db)
    lim = plans.user_limits(user)
    daily = lim.downloads_per_day
    used = await _downloads_last_day(db, user.id)
    if daily is not None and used >= daily:
        raise HTTPException(status_code=429, detail=_limit_text(daily))
    wait = downloads.WAIT_SECONDS if lim.wait_for_ad else 0
    return {
        "ticket": downloads.make_ticket(user.id, episode_id, wait),
        "wait_seconds": wait,
        "remaining": None if daily is None else daily - used,
        "speed": lim.speed,
        "plan": plans.user_plan(user),
    }


@router.get("/{episode_id}/download")
async def download_file(
    episode_id: int,
    request: Request,
    ticket: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """Envoie le fichier de l'épisode (Range accepté pour reprendre) à qui présente un ticket valable."""
    try:
        t = downloads.check_ticket(ticket, episode_id)
    except downloads.TicketError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    ep, anime = await _downloadable(episode_id, db)

    known = (await db.execute(select(DownloadLog.id).where(DownloadLog.jti == t.jti))).first()
    if not known:  # premier appel de ce ticket : on le compte (les reprises ne recomptent pas)
        owner = await db.get(User, t.user_id)
        daily = plans.user_limits(owner).downloads_per_day if owner else downloads.DAILY_LIMIT
        if daily is not None and await _downloads_last_day(db, t.user_id) >= daily:
            raise HTTPException(status_code=429, detail=_limit_text(daily))
        db.add(DownloadLog(user_id=t.user_id, episode_id=ep.id, jti=t.jti))
        try:
            await db.commit()
        except IntegrityError:  # deux requêtes en même temps : l'autre a déjà compté
            await db.rollback()

    name = downloads.download_filename(
        anime.title,
        anime.type.value == "film",
        ep.season_number,
        ep.episode_number,
        ep.language.value if hasattr(ep.language, "value") else str(ep.language),
    )
    return await _telegram_response(ep, request, db, download_name=name)


@router.get("/{episode_id}/stream")
async def stream(
    episode_id: int,
    request: Request,
    server: Optional[str] = Query(None, pattern="^(servcey[12]|tmcooper)$"),
    db: AsyncSession = Depends(get_db),
):
    """Renvoie l'URL de lecture.

    - sans server : servcey1 (Telegram), puis servcey2 (Byse), puis TMCooper en dernier recours ;
    - server=servcey1/2 : ce serveur s'il est dispo, sinon le lien TMCooper s'il existe ;
    - server=tmcooper : lien M3U8/MP4 résolu par TMCooper, rafraîchi toutes les 30 min par la synchro.
    """
    result = await db.execute(select(Episode).where(Episode.id == episode_id))
    ep = result.scalar_one_or_none()
    if not ep:
        raise HTTPException(status_code=404, detail="Épisode introuvable")

    def _tmcooper_response() -> StreamResponse:
        return StreamResponse(url=ep.stream_url, type=ep.stream_type)

    if server == "tmcooper":
        if not ep.stream_url:
            raise HTTPException(status_code=404, detail="Aucun lien TMCooper pour cet épisode")
        return _tmcooper_response()

    # Sans serveur demandé : d'abord les fichiers hébergés par MagiStream, TMCooper seulement en dernier recours
    # (ses liens sont souvent périmés : une vidéo qui ne démarre pas vient souvent de là).
    if server in (None, "servcey1") and ep.servcey1_available and ep.servcey1_file_id:
        token = make_token(episode_id)
        return StreamResponse(url=f"{_public_base(request)}/api/episodes/{episode_id}/video?t={token}", type="mp4")

    if server in (None, "servcey2") and ep.servcey2_available and ep.servcey2_file_code:
        url = await byse.get_embed_url(ep.servcey2_file_code)
        return StreamResponse(url=url)

    if ep.stream_url:
        return _tmcooper_response()

    if server == "servcey1":
        if ep.servcey1_available and not ep.servcey1_file_id:
            raise HTTPException(status_code=404, detail="Épisode marqué disponible mais sans fichier servcey1 (à renvoyer)")
        raise HTTPException(status_code=404, detail="Aucun fichier servcey1 pour cet épisode")
    raise HTTPException(status_code=404, detail="Aucune source de lecture disponible pour cet épisode")


@router.get("/{episode_id}/video")
async def video_proxy(
    episode_id: int,
    request: Request,
    t: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """Vidéo servie depuis Telegram (MTProto, sans limite de taille, avec Range).

    Exige un jeton signé (?t=...) obtenu via /stream : l'id seul ne suffit pas.
    """
    if not check_token(episode_id, t):
        raise HTTPException(status_code=403, detail="Lien expiré ou invalide")
    ep = (await db.execute(select(Episode).where(Episode.id == episode_id))).scalar_one_or_none()
    if not ep:
        raise HTTPException(status_code=404, detail="Épisode introuvable")
    return await _telegram_response(ep, request, db)


_thumb_cache: dict[int, bytes] = {}


@router.get("/{episode_id}/thumb")
async def episode_thumb(episode_id: int, background: BackgroundTasks, db: AsyncSession = Depends(get_db)):
    """Vignette de l'épisode : sur R2 si elle y est (redirection), sinon lue dans le canal Telegram.

    Avec R2 configuré, une vignette encore dans Telegram est envoyée sur R2 à la première lecture :
    l'API renvoie ensuite directement l'adresse R2 et ce point d'accès n'est plus sollicité.
    """
    ep = (await db.execute(select(Episode).where(Episode.id == episode_id))).scalar_one_or_none()
    if ep and thumbs.is_r2_url(ep.thumbnail_url):
        return RedirectResponse(ep.thumbnail_url, status_code=302, headers={"Cache-Control": "public, max-age=3600"})
    if not ep or not ep.thumb_msg_id:
        raise HTTPException(status_code=404, detail="Vignette introuvable")
    data = _thumb_cache.get(ep.thumb_msg_id)
    if data is None:
        from services import botpool

        client = botpool.pool.any_client()
        if client is None:
            raise HTTPException(status_code=503, detail="Aucun bot Telegram disponible")
        try:
            msg = await client.get_messages(settings.TELEGRAM_CHANNEL_ID, ep.thumb_msg_id)
            if not msg or not msg.photo:
                raise HTTPException(status_code=404, detail="Vignette introuvable")
            buf = await client.download_media(msg, in_memory=True)
            data = buf.getvalue()
        except HTTPException:
            raise
        except Exception as exc:  # noqa: BLE001
            logger.exception("thumb ep %s", episode_id)
            raise HTTPException(status_code=503, detail=f"Erreur Telegram: {exc}")
        if thumbs.enabled():
            background.add_task(thumbs.migrate_one, ep.id, data, ep.thumb_msg_id)  # R2 : plus de cache en mémoire
        else:
            if len(_thumb_cache) >= 400:
                _thumb_cache.pop(next(iter(_thumb_cache)))
            _thumb_cache[ep.thumb_msg_id] = data
    return Response(
        content=data,
        media_type="image/jpeg",
        headers={"Cache-Control": "public, max-age=604800, immutable"},
    )


@router.get("/{episode_id}/like", response_model=LikeResponse)
async def like_status(
    episode_id: int,
    request: Request,
    user: User | None = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
):
    """L'épisode est-il déjà aimé par ce visiteur (compte connecté, sinon son adresse IP) ?"""
    ep = (await db.execute(select(Episode).where(Episode.id == episode_id))).scalar_one_or_none()
    if not ep:
        raise HTTPException(status_code=404, detail="Épisode introuvable")
    if user:
        q = select(EpisodeLike.id).where(EpisodeLike.episode_id == episode_id, EpisodeLike.user_id == user.id)
    else:
        q = select(EpisodeLike.id).where(
            EpisodeLike.episode_id == episode_id,
            EpisodeLike.ip_address == get_client_ip(request),
            EpisodeLike.user_id.is_(None),
        )
    liked = (await db.execute(q)).first() is not None
    return LikeResponse(liked=liked, likes_count=ep.likes_count)


@router.post("/{episode_id}/like", response_model=LikeResponse)
async def like_episode(
    episode_id: int,
    request: Request,
    user: User | None = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Episode).where(Episode.id == episode_id))
    ep = result.scalar_one_or_none()
    if not ep:
        raise HTTPException(status_code=404, detail="Épisode introuvable")

    if user:
        existing = await db.execute(
            select(EpisodeLike).where(
                EpisodeLike.episode_id == episode_id,
                EpisodeLike.user_id == user.id,
            )
        )
    else:
        ip = get_client_ip(request)
        existing = await db.execute(
            select(EpisodeLike).where(
                EpisodeLike.episode_id == episode_id,
                EpisodeLike.ip_address == ip,
                EpisodeLike.user_id.is_(None),
            )
        )

    if existing.scalar_one_or_none():
        return LikeResponse(liked=True, likes_count=ep.likes_count)

    like = EpisodeLike(
        episode_id=episode_id,
        user_id=user.id if user else None,
        ip_address=get_client_ip(request) if not user else None,
    )
    db.add(like)
    ep.likes_count += 1
    await db.commit()
    return LikeResponse(liked=True, likes_count=ep.likes_count)


@router.delete("/{episode_id}/like", response_model=LikeResponse)
async def unlike_episode(
    episode_id: int,
    request: Request,
    user: User | None = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Episode).where(Episode.id == episode_id))
    ep = result.scalar_one_or_none()
    if not ep:
        raise HTTPException(status_code=404, detail="Épisode introuvable")

    if user:
        q = select(EpisodeLike).where(
            EpisodeLike.episode_id == episode_id,
            EpisodeLike.user_id == user.id,
        )
    else:
        ip = get_client_ip(request)
        q = select(EpisodeLike).where(
            EpisodeLike.episode_id == episode_id,
            EpisodeLike.ip_address == ip,
            EpisodeLike.user_id.is_(None),
        )

    existing = await db.execute(q)
    like = existing.scalar_one_or_none()
    if not like:
        return LikeResponse(liked=False, likes_count=ep.likes_count)

    await db.delete(like)
    ep.likes_count = max(0, ep.likes_count - 1)
    await db.commit()
    return LikeResponse(liked=False, likes_count=ep.likes_count)
