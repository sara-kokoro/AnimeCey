from __future__ import annotations

import math
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from pydantic import BaseModel
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import require_admin, require_anime_adder
from models_app import BroadcastImage
from database import get_db
from datetime import datetime, timedelta, timezone

from models import (
    DownloadLog,
    Anime,
    Broadcast,
    BroadcastRead,
    Comment,
    Episode,
    Folder,
    FolderType,
    User,
    UserRole,
)
from schemas import (
    AdminStatsResponse,
    AnimeCreate,
    AnimeUpdate,
    BroadcastCreate,
    BroadcastPublic,
    EpisodeAdmin,
    EpisodeCreate,
    EpisodeUpdate,
    SetFeaturedRequest,
    SetRoleRequest,
    UserPublic,
)
from services import byse, push as push_service

router = APIRouter()


# ── Stats ──────────────────────────────────────────────────────────────


@router.get("/stats")
async def stats(admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    animes_count = (await db.execute(select(func.count()).select_from(Anime))).scalar() or 0
    episodes_count = (await db.execute(select(func.count()).select_from(Episode))).scalar() or 0
    users_count = (await db.execute(select(func.count()).select_from(User))).scalar() or 0
    comments_count = (await db.execute(select(func.count()).select_from(Comment))).scalar() or 0

    recent = await db.execute(select(Episode).order_by(Episode.created_at.desc()).limit(10))
    recent_uploads = [EpisodeAdmin.model_validate(ep) for ep in recent.scalars().all()]

    midnight = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    downloads_today = (await db.execute(select(func.count()).select_from(DownloadLog).where(DownloadLog.created_at >= midnight))).scalar() or 0

    async def _paying(plan: str) -> int:
        q = select(func.count()).select_from(User).where(
            User.plan == plan, (User.plan_expires_at.is_(None)) | (User.plan_expires_at > datetime.now(timezone.utc))
        )
        return (await db.execute(q)).scalar() or 0

    return AdminStatsResponse(
        downloads_today=downloads_today,
        pro_users=await _paying("pro"),
        mage_users=await _paying("mage"),
        animes_count=animes_count,
        episodes_count=episodes_count,
        users_count=users_count,
        comments_count=comments_count,
        recent_uploads=recent_uploads,
    )


# ── Animes ─────────────────────────────────────────────────────────────


@router.get("/animes")
async def admin_list_animes(
    page: int = Query(1, ge=1),
    limit: int = Query(24, ge=1, le=100),
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    total_q = await db.execute(select(func.count()).select_from(Anime))
    total = total_q.scalar() or 0
    pages = max(1, math.ceil(total / limit))
    result = await db.execute(
        select(Anime).order_by(Anime.created_at.desc()).offset((page - 1) * limit).limit(limit)
    )
    items = [
        {**AnimeCreate.model_validate(a, from_attributes=True).model_dump(), "id": a.id, "created_at": a.created_at.isoformat()}
        for a in result.scalars().all()
    ]
    return {"items": items, "total": total, "page": page, "pages": pages}


@router.post("/animes", status_code=201)
async def admin_create_anime(
    body: AnimeCreate,
    admin: User = Depends(require_anime_adder),
    db: AsyncSession = Depends(get_db),
):
    anime = Anime(**body.model_dump())
    db.add(anime)
    await db.commit()
    await db.refresh(anime)

    root_folder = Folder(
        anime_id=anime.id,
        name=anime.title,
        folder_type=FolderType.anime,
    )
    db.add(root_folder)
    await db.commit()

    from services import aliases

    aliases.schedule_sync(anime.id)
    return {"id": anime.id, "title": anime.title, "folder_id": root_folder.id}


@router.put("/animes/{anime_id}")
async def admin_update_anime(
    anime_id: int,
    body: AnimeUpdate,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Anime).where(Anime.id == anime_id))
    anime = result.scalar_one_or_none()
    if not anime:
        raise HTTPException(status_code=404, detail="Animé introuvable")
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(anime, key, value)
    await db.commit()
    await db.refresh(anime)
    return {"id": anime.id, "title": anime.title}


@router.delete("/animes/{anime_id}", status_code=204)
async def admin_delete_anime(
    anime_id: int,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    raise HTTPException(status_code=410, detail="La suppression d'un contenu se fait uniquement dans le bot.")
    result = await db.execute(select(Anime).where(Anime.id == anime_id))
    anime = result.scalar_one_or_none()
    if not anime:
        raise HTTPException(status_code=404, detail="Animé introuvable")
    await db.delete(anime)
    await db.commit()


@router.put("/animes/{anime_id}/featured")
async def set_featured(
    anime_id: int,
    body: SetFeaturedRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Anime).where(Anime.id == anime_id))
    anime = result.scalar_one_or_none()
    if not anime:
        raise HTTPException(status_code=404, detail="Animé introuvable")
    anime.is_featured = body.is_featured
    await db.commit()
    return {"id": anime.id, "is_featured": anime.is_featured}


# ── Episodes ───────────────────────────────────────────────────────────


@router.get("/episodes")
async def admin_list_episodes(
    folder_id: int | None = None,
    anime_id: int | None = None,
    language: str | None = None,
    season: int | None = None,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    q = select(Episode)
    if folder_id:
        q = q.where(Episode.folder_id == folder_id)
    if anime_id:
        q = q.where(Episode.anime_id == anime_id)
    if language:
        q = q.where(Episode.language == language)
    if season:
        q = q.where(Episode.season_number == season)
    result = await db.execute(q.order_by(Episode.episode_number))
    return [EpisodeAdmin.model_validate(ep) for ep in result.scalars().all()]


@router.post("/episodes", status_code=201)
async def admin_create_episode(
    body: EpisodeCreate,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    ep = Episode(**body.model_dump())
    db.add(ep)
    await db.commit()
    await db.refresh(ep)
    return EpisodeAdmin.model_validate(ep)


@router.put("/episodes/{episode_id}")
async def admin_update_episode(
    episode_id: int,
    body: EpisodeUpdate,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Episode).where(Episode.id == episode_id))
    ep = result.scalar_one_or_none()
    if not ep:
        raise HTTPException(status_code=404, detail="Épisode introuvable")
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(ep, key, value)
    await db.commit()
    await db.refresh(ep)
    return EpisodeAdmin.model_validate(ep)


@router.delete("/episodes/{episode_id}", status_code=204)
async def admin_delete_episode(
    episode_id: int,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    raise HTTPException(status_code=410, detail="La suppression d'un contenu se fait uniquement dans le bot.")
    result = await db.execute(select(Episode).where(Episode.id == episode_id))
    ep = result.scalar_one_or_none()
    if not ep:
        raise HTTPException(status_code=404, detail="Épisode introuvable")
    if ep.servcey2_file_code:
        await byse.delete_file(ep.servcey2_file_code)
    await db.delete(ep)
    await db.commit()


@router.get("/recent-uploads")
async def recent_uploads(
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Episode).order_by(Episode.created_at.desc()).limit(10))
    return [EpisodeAdmin.model_validate(ep) for ep in result.scalars().all()]


# ── Users ──────────────────────────────────────────────────────────────


@router.get("/users")
async def admin_list_users(
    page: int = Query(1, ge=1),
    limit: int = Query(24, ge=1, le=100),
    search: str | None = None,
    role: str | None = None,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    q = select(User)
    if search:
        q = q.where(User.username.ilike(f"%{search}%") | User.email.ilike(f"%{search}%"))
    if role:
        q = q.where(User.role == role)
    total_q = await db.execute(select(func.count()).select_from(q.subquery()))
    total = total_q.scalar() or 0
    pages = max(1, math.ceil(total / limit))
    result = await db.execute(q.order_by(User.created_at.desc()).offset((page - 1) * limit).limit(limit))
    items = [UserPublic.model_validate(u).model_dump() for u in result.scalars().all()]
    return {"items": items, "total": total, "page": page, "pages": pages}


@router.put("/users/{user_id}/role")
async def admin_set_role(
    user_id: int,
    body: SetRoleRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable")
    user.role = body.role
    await db.commit()
    return {"id": user.id, "role": user.role.value if hasattr(user.role, "value") else user.role}


@router.delete("/users/{user_id}", status_code=204)
async def admin_delete_user(
    user_id: int,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="Utilisateur introuvable")
    await db.delete(user)
    await db.commit()


# ── Comments ───────────────────────────────────────────────────────────


@router.get("/comments")
async def admin_list_comments(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    search: str | None = None,
    anime_id: int | None = None,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    q = select(Comment)
    if search:
        q = q.where(Comment.content.ilike(f"%{search}%"))
    if anime_id:
        sub = select(Episode.id).where(Episode.anime_id == anime_id)
        q = q.where(Comment.episode_id.in_(sub))
    total_q = await db.execute(select(func.count()).select_from(q.subquery()))
    total = total_q.scalar() or 0
    pages = max(1, math.ceil(total / limit))
    result = await db.execute(q.order_by(Comment.created_at.desc()).offset((page - 1) * limit).limit(limit))
    items = []
    for c in result.scalars().all():
        items.append({
            "id": c.id,
            "episode_id": c.episode_id,
            "user_id": c.user_id,
            "content": c.content,
            "is_deleted": c.is_deleted,
            "likes_count": c.likes_count,
            "created_at": c.created_at.isoformat(),
        })
    return {"items": items, "total": total, "page": page, "pages": pages}


@router.delete("/comments/{comment_id}", status_code=204)
async def admin_delete_comment(
    comment_id: int,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Comment).where(Comment.id == comment_id))
    comment = result.scalar_one_or_none()
    if not comment:
        raise HTTPException(status_code=404, detail="Commentaire introuvable")
    comment.content = "[Commentaire supprimé]"
    comment.is_deleted = True
    await db.commit()


# ── Broadcasts ─────────────────────────────────────────────────────────


@router.get("/broadcasts")
async def admin_list_broadcasts(
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Broadcast).order_by(Broadcast.created_at.desc()))
    return [
        BroadcastPublic.model_validate(b).model_dump()
        for b in result.scalars().all()
    ]


@router.post("/broadcasts", status_code=201)
async def admin_create_broadcast(
    body: BroadcastCreate,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    broadcast = Broadcast(
        title=body.title,
        content=body.content,
        image_url=body.image_url,
        caption=body.caption,
        type=body.type,
        target=body.target,
        admin_id=admin.id,
    )
    db.add(broadcast)
    await db.commit()
    await db.refresh(broadcast)

    sent = await push_service.broadcast(
        db, broadcast.id, body.target, body.title, body.content
    )
    app_sent = 0
    if body.target == "all":  # le broadcast part aussi sur les téléphones (notification de l'App, avec l'image)
        app_sent = await _app_notification(db, broadcast)
    return {"id": broadcast.id, "push_sent": sent, "app_sent": app_sent}


_IMG_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}


async def _image_bytes(db: AsyncSession, ref: str | None) -> tuple[bytes, str] | None:
    """L'image d'un broadcast : « upload:<id> » (envoyée par l'admin, gardée quelques jours) ou une adresse http(s)."""
    if not ref:
        return None
    try:
        if ref.startswith("upload:"):
            row = await db.get(BroadcastImage, int(ref.split(":", 1)[1]))
            return (row.data, row.mime) if row else None
        if ref.startswith(("http://", "https://")):
            import httpx

            async with httpx.AsyncClient(timeout=15, follow_redirects=True) as c:
                r = await c.get(ref)
            mime = r.headers.get("content-type", "").split(";")[0].strip()
            if r.is_success and mime in _IMG_TYPES and len(r.content) <= 5_000_000:
                return r.content, mime
    except Exception:  # noqa: BLE001 — pas d'image : la notification part quand même
        return None
    return None


async def _app_notification(db: AsyncSession, broadcast: Broadcast) -> int:
    import os
    import re

    from models_ads import AppNotification
    from services import fcm

    broadcast_ref = broadcast.image_url
    img = await _image_bytes(db, broadcast_ref)
    text = re.sub(r"<[^>]+>", " ", broadcast.content or "")
    text = " ".join(text.split())[:240]
    n = AppNotification(title=(broadcast.title or "MagiStream")[:120], body=text, image=img[0] if img else None, image_mime=img[1] if img else None, path="/")
    db.add(n)
    await db.commit()
    await db.refresh(n)
    if img:  # l'image est servie par /api/app-notifications/<id>/image ; le broadcast du site la réutilise
        broadcast.image_url = f"/api/app-notifications/{n.id}/image"
        used = (broadcast_ref or "")
        await db.execute(delete(BroadcastImage).where(BroadcastImage.created_at < datetime.now(timezone.utc) - timedelta(days=3)))
        if used.startswith("upload:"):  # image temporaire : effacée dès qu'elle a servi
            await db.execute(delete(BroadcastImage).where(BroadcastImage.id == int(used.split(":", 1)[1])))
        await db.commit()
    base = os.getenv("PUBLIC_BASE_URL", "").rstrip("/")
    image_url = f"{base}/api/app-notifications/{n.id}/image" if base and img else None
    sent, _total = await fcm.send_app_notification(n.id, n.title, n.body, n.path, image_url)
    return sent


@router.post("/broadcasts/image")
async def admin_upload_broadcast_image(file: UploadFile = File(...), admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)):
    """Envoie l'image d'un broadcast (5 Mo max). Mets ensuite « image_url »: « upload:<id> » dans le broadcast. Effacée après 3 jours."""
    data = await file.read()
    mime = (file.content_type or "").lower()
    if mime not in _IMG_TYPES:
        raise HTTPException(400, "Envoie une image JPG, PNG, WebP ou GIF.")
    if len(data) > 5_000_000:
        raise HTTPException(400, "Image trop lourde (5 Mo maximum).")
    row = BroadcastImage(mime=mime, data=data)
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return {"id": row.id, "image_url": f"upload:{row.id}"}


@router.delete("/broadcasts/{broadcast_id}", status_code=204)
async def admin_delete_broadcast(
    broadcast_id: int,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Broadcast).where(Broadcast.id == broadcast_id))
    broadcast = result.scalar_one_or_none()
    if not broadcast:
        raise HTTPException(status_code=404, detail="Annonce introuvable")
    await db.execute(delete(BroadcastRead).where(BroadcastRead.broadcast_id == broadcast_id))
    await db.delete(broadcast)
    await db.commit()


# ── Droits de diffusion (enregistrés ; ils ne bloquent pas la lecture) ──────────────────
class RightsIn(BaseModel):
    rights: str
    note: Optional[str] = None


@router.put("/rights/{anime_id}")
async def set_rights(anime_id: int, body: RightsIn, _admin=Depends(require_admin), db: AsyncSession = Depends(get_db)):
    if body.rights not in ("none", "own", "licensed"):
        raise HTTPException(400, "Droits : none, own ou licensed.")
    anime = await db.get(Anime, anime_id)
    if anime is None:
        raise HTTPException(404, "Titre introuvable.")
    anime.rights, anime.rights_note = body.rights, (body.note or None)
    await db.commit()
    return {"id": anime.id, "rights": anime.rights, "rights_note": anime.rights_note}
