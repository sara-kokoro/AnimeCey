"""Blog : lecture publique des articles + gestion par l'admin (créer, modifier, supprimer)."""

from __future__ import annotations

import hashlib
import json
import math
import re
import unicodedata
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from auth import get_current_user, get_current_user_optional, require_admin
from database import get_db
from models import User, UserRole
from models_blog import BlogComment, BlogImage, BlogLike, BlogPack, BlogPost
from services import httpcache

router = APIRouter()        # /api/blog : public
admin_router = APIRouter()  # /api/admin/blog : réservé aux admins


# ── Outils ─────────────────────────────────────────────────────────────


def slugify(text: str) -> str:
    """« Les genres d'animés expliqués » -> « les-genres-d-animes-expliques »."""
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()).strip("-")
    return slug[:80].strip("-") or "article"


async def unique_slug(db: AsyncSession, wanted: str, exclude_id: int | None = None) -> str:
    base = slugify(wanted)
    slug, n = base, 2
    while True:
        q = select(BlogPost.id).where(BlogPost.slug == slug)
        if exclude_id is not None:
            q = q.where(BlogPost.id != exclude_id)
        if not (await db.execute(q)).first():
            return slug
        slug = f"{base}-{n}"
        n += 1


def make_excerpt(content: str, limit: int = 180) -> str:
    """Début du texte sans la mise en forme Markdown."""
    text = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", content)
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"[#>*_`\-]+", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def _iso(d: datetime | None) -> str | None:
    return d.isoformat() if d else None


def _card(p: BlogPost) -> dict:
    return {
        "id": p.id,
        "slug": p.slug,
        "title": p.title,
        "excerpt": p.excerpt,
        "cover_url": p.cover_url,
        "author": p.author,
        "is_sponsored": p.is_sponsored,
        "sponsor_name": p.sponsor_name,
        "published_at": _iso(p.published_at),
    }


def _full(p: BlogPost) -> dict:
    return {**_card(p), "content": p.content, "dofollow": p.dofollow, "updated_at": _iso(p.updated_at)}


def _admin(p: BlogPost) -> dict:
    return {**_full(p), "published": p.published}


def _visible():
    return (BlogPost.published.is_(True), BlogPost.published_at <= datetime.now(timezone.utc))


def _check_url(url: Optional[str]) -> Optional[str]:
    url = (url or "").strip()
    if not url:
        return None
    if not (url.startswith("https://") or url.startswith("http://") or url.startswith("/")):
        raise HTTPException(status_code=422, detail="L'image de couverture doit commencer par https://")
    return url


# ── Public ─────────────────────────────────────────────────────────────


@router.get("")
async def list_posts(
    page: int = Query(1, ge=1),
    limit: int = Query(12, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
):
    total = (await db.execute(select(func.count()).select_from(BlogPost).where(*_visible()))).scalar() or 0
    rows = (
        await db.execute(
            select(BlogPost)
            .where(*_visible())
            .order_by(BlogPost.published_at.desc(), BlogPost.id.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).scalars().all()
    return {
        "items": [_card(p) for p in rows],
        "total": total,
        "page": page,
        "pages": max(1, math.ceil(total / limit)),
    }


@router.get("/sitemap/entries")
async def sitemap_entries(db: AsyncSession = Depends(get_db)):
    rows = (
        await db.execute(
            select(BlogPost.slug, BlogPost.updated_at, BlogPost.published_at)
            .where(*_visible())
            .order_by(BlogPost.published_at.desc())
        )
    ).all()
    return [{"slug": r.slug, "updated_at": _iso(r.updated_at or r.published_at)} for r in rows]


@router.get("/media/{image_id}")
async def get_media(image_id: int, db: AsyncSession = Depends(get_db)):
    """Image d'un article (le contenu d'une image ne change jamais : cache d'un an côté navigateur)."""
    img = (await db.execute(select(BlogImage).where(BlogImage.id == image_id))).scalar_one_or_none()
    if not img:
        raise HTTPException(status_code=404, detail="Image introuvable")
    return Response(
        content=img.data,
        media_type=img.mime,
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )


async def _pack_items(db: AsyncSession) -> list[dict]:
    posts = (
        await db.execute(
            select(BlogPost).where(*_visible()).order_by(BlogPost.published_at.desc(), BlogPost.id.desc()).limit(100)
        )
    ).scalars().all()
    likes = dict(
        (await db.execute(select(BlogLike.post_id, func.count()).group_by(BlogLike.post_id))).all()
    )
    return [{**_full(p), "likes_count": likes.get(p.id, 0)} for p in posts]


@router.get("/pack")
async def get_pack(since: str = Query("", max_length=40), db: AsyncSession = Depends(get_db)):
    """Journal de l'application. Les articles ne sont renvoyés que si la version a changé."""
    pack = await db.get(BlogPack, 1)
    if pack:
        version, items = pack.version, None
    else:
        # jamais publié : on sert les articles en direct (les « j'aime » ne changent pas la version)
        items = await _pack_items(db)
        stable = [{k: v for k, v in i.items() if k != "likes_count"} for i in items]
        version = "live-" + hashlib.sha1(json.dumps(stable, sort_keys=True).encode()).hexdigest()[:16]
    if since == version:
        return {"changed": False, "version": version, "items": []}
    return {"changed": True, "version": version, "items": items if items is not None else json.loads(pack.data)}


async def _visible_post_id(db: AsyncSession, slug: str) -> int:
    post_id = (await db.execute(select(BlogPost.id).where(BlogPost.slug == slug, *_visible()))).scalar_one_or_none()
    if post_id is None:
        raise HTTPException(status_code=404, detail="Article introuvable")
    return post_id


async def _like_state(db: AsyncSession, post_id: int, user_id: int | None) -> dict:
    count = (await db.execute(select(func.count()).select_from(BlogLike).where(BlogLike.post_id == post_id))).scalar() or 0
    liked = False
    if user_id is not None:
        liked = bool((await db.execute(
            select(BlogLike.id).where(BlogLike.post_id == post_id, BlogLike.user_id == user_id)
        )).first())
    return {"liked": liked, "likes_count": count}


@router.get("/{slug}/like")
async def like_state(slug: str, user: Optional[User] = Depends(get_current_user_optional), db: AsyncSession = Depends(get_db)):
    return await _like_state(db, await _visible_post_id(db, slug), user.id if user else None)


@router.post("/{slug}/like")
async def like(slug: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    post_id, user_id = await _visible_post_id(db, slug), user.id
    if not (await _like_state(db, post_id, user_id))["liked"]:
        db.add(BlogLike(post_id=post_id, user_id=user_id))
        try:
            await db.commit()
        except IntegrityError:  # double appui simultané
            await db.rollback()
    return await _like_state(db, post_id, user_id)


@router.delete("/{slug}/like")
async def unlike(slug: str, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    post_id, user_id = await _visible_post_id(db, slug), user.id
    await db.execute(delete(BlogLike).where(BlogLike.post_id == post_id, BlogLike.user_id == user_id))
    await db.commit()
    return await _like_state(db, post_id, user_id)


class CommentIn(BaseModel):
    content: str = Field(min_length=2, max_length=1000)


def _comment(c: BlogComment, username: str) -> dict:
    return {"id": c.id, "content": c.content, "created_at": _iso(c.created_at), "user_id": c.user_id, "username": username}


@router.get("/{slug}/comments")
async def list_comments(slug: str, db: AsyncSession = Depends(get_db)):
    post_id = await _visible_post_id(db, slug)
    rows = (await db.execute(
        select(BlogComment, User.username)
        .join(User, User.id == BlogComment.user_id)
        .where(BlogComment.post_id == post_id)
        .order_by(BlogComment.created_at.desc(), BlogComment.id.desc())
        .limit(200)
    )).all()
    return [_comment(c, name) for c, name in rows]


@router.post("/{slug}/comments")
async def add_comment(slug: str, body: CommentIn, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    post_id = await _visible_post_id(db, slug)
    content = body.content.strip()
    if len(content) < 2:
        raise HTTPException(status_code=422, detail="Commentaire trop court")
    recent = (await db.execute(
        select(BlogComment.id).where(
            BlogComment.user_id == user.id,
            BlogComment.created_at > datetime.now(timezone.utc) - timedelta(seconds=15),
        )
    )).first()
    if recent:
        raise HTTPException(status_code=429, detail="Attends quelques secondes avant de commenter à nouveau.")
    comment = BlogComment(post_id=post_id, user_id=user.id, content=content)
    db.add(comment)
    await db.commit()
    await db.refresh(comment)
    httpcache.clear()
    return _comment(comment, user.username)


@router.delete("/comments/{comment_id}")
async def delete_comment(comment_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    comment = await db.get(BlogComment, comment_id)
    if not comment:
        raise HTTPException(status_code=404, detail="Commentaire introuvable")
    if comment.user_id != user.id and user.role != UserRole.admin:
        raise HTTPException(status_code=403, detail="Tu ne peux supprimer que tes commentaires")
    await db.delete(comment)
    await db.commit()
    httpcache.clear()
    return {"deleted": comment_id}


@router.get("/{slug}")
async def get_post(slug: str, db: AsyncSession = Depends(get_db)):
    post = (await db.execute(select(BlogPost).where(BlogPost.slug == slug, *_visible()))).scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=404, detail="Article introuvable")
    return _full(post)


# ── Admin ──────────────────────────────────────────────────────────────


class PostIn(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    slug: Optional[str] = Field(default=None, max_length=160)
    excerpt: str = Field(default="", max_length=400)
    content: str = Field(min_length=1, max_length=60000)
    cover_url: Optional[str] = Field(default=None, max_length=600)
    author: str = Field(default="Rédaction Magi-Stream", max_length=80)
    is_sponsored: bool = False
    sponsor_name: Optional[str] = Field(default=None, max_length=120)
    dofollow: bool = False
    published: bool = True
    published_at: Optional[datetime] = None


@admin_router.get("")
async def admin_list(
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=100),
    _admin_user=Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    total = (await db.execute(select(func.count()).select_from(BlogPost))).scalar() or 0
    rows = (
        await db.execute(
            select(BlogPost)
            .order_by(BlogPost.published_at.desc(), BlogPost.id.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
    ).scalars().all()
    return {"items": [_admin(p) for p in rows], "total": total, "page": page, "pages": max(1, math.ceil(total / limit))}


_IMAGE_SIGNATURES = {
    "image/jpeg": b"\xff\xd8\xff",
    "image/png": b"\x89PNG",
    "image/webp": b"RIFF",
    "image/gif": b"GIF8",
}
_MAX_IMAGE_BYTES = 4 * 1024 * 1024


@admin_router.post("/images")
async def admin_upload_image(
    file: UploadFile = File(...),
    _admin_user=Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Envoie une image (JPEG, PNG, WebP ou GIF, 4 Mo max). Renvoie son adresse à coller dans l'article."""
    data = await file.read(_MAX_IMAGE_BYTES + 1)
    if len(data) > _MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image trop lourde (4 Mo maximum)")
    mime = (file.content_type or "").lower()
    signature = _IMAGE_SIGNATURES.get(mime)
    if not signature or not data.startswith(signature):
        raise HTTPException(status_code=422, detail="Format non pris en charge (JPEG, PNG, WebP ou GIF)")
    img = BlogImage(mime=mime, data=data)
    db.add(img)
    await db.commit()
    await db.refresh(img)
    return {"id": img.id, "url": f"/api/blog/media/{img.id}", "size": len(data)}


@admin_router.post("/publish-pack")
async def admin_publish_pack(_admin_user=Depends(require_admin), db: AsyncSession = Depends(get_db)):
    """« Actualiser le blog » : fige les articles visibles sous une nouvelle version."""
    version = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S%f")
    data = json.dumps(await _pack_items(db), ensure_ascii=False)
    pack = await db.get(BlogPack, 1)
    if pack:
        pack.version, pack.data = version, data
    else:
        db.add(BlogPack(id=1, version=version, data=data))
    await db.commit()
    httpcache.clear()
    return {"version": version}


@admin_router.post("/seed")
async def admin_seed(_admin_user=Depends(require_admin), db: AsyncSession = Depends(get_db)):
    """Ajoute les articles d'exemple, seulement si le blog est vide."""
    from services.blog_seed import SEED_POSTS

    total = (await db.execute(select(func.count()).select_from(BlogPost))).scalar() or 0
    if total:
        raise HTTPException(status_code=409, detail="Le blog contient déjà des articles.")
    now = datetime.now(timezone.utc)
    for i, data in enumerate(SEED_POSTS):
        db.add(
            BlogPost(
                slug=await unique_slug(db, data["title"]),
                title=data["title"],
                excerpt=make_excerpt(data["content"]),
                content=data["content"],
                author="Rédaction Magi-Stream",
                published=True,
                published_at=now.replace(microsecond=0) - timedelta(minutes=i),
            )
        )
        await db.flush()
    await db.commit()
    httpcache.clear()
    return {"created": len(SEED_POSTS)}


@admin_router.post("")
async def admin_create(body: PostIn, _admin_user=Depends(require_admin), db: AsyncSession = Depends(get_db)):
    post = BlogPost(
        slug=await unique_slug(db, body.slug or body.title),
        title=body.title.strip(),
        excerpt=(body.excerpt or "").strip() or make_excerpt(body.content),
        content=body.content,
        cover_url=_check_url(body.cover_url),
        author=body.author.strip() or "Rédaction Magi-Stream",
        is_sponsored=body.is_sponsored,
        sponsor_name=(body.sponsor_name or "").strip() or None,
        dofollow=body.dofollow,
        published=body.published,
        published_at=body.published_at or datetime.now(timezone.utc),
    )
    db.add(post)
    await db.commit()
    await db.refresh(post)
    httpcache.clear()
    return _admin(post)


@admin_router.put("/{post_id}")
async def admin_update(
    post_id: int, body: PostIn, _admin_user=Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    post = (await db.execute(select(BlogPost).where(BlogPost.id == post_id))).scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=404, detail="Article introuvable")
    if body.slug and slugify(body.slug) != post.slug:
        post.slug = await unique_slug(db, body.slug, exclude_id=post.id)
    post.title = body.title.strip()
    post.excerpt = (body.excerpt or "").strip() or make_excerpt(body.content)
    post.content = body.content
    post.cover_url = _check_url(body.cover_url)
    post.author = body.author.strip() or "Rédaction Magi-Stream"
    post.is_sponsored = body.is_sponsored
    post.sponsor_name = (body.sponsor_name or "").strip() or None
    post.dofollow = body.dofollow
    post.published = body.published
    if body.published_at:
        post.published_at = body.published_at
    await db.commit()
    await db.refresh(post)
    httpcache.clear()
    return _admin(post)


@admin_router.delete("/{post_id}")
async def admin_delete(post_id: int, _admin_user=Depends(require_admin), db: AsyncSession = Depends(get_db)):
    post = (await db.execute(select(BlogPost).where(BlogPost.id == post_id))).scalar_one_or_none()
    if not post:
        raise HTTPException(status_code=404, detail="Article introuvable")
    await db.execute(delete(BlogLike).where(BlogLike.post_id == post_id))
    await db.execute(delete(BlogComment).where(BlogComment.post_id == post_id))
    await db.delete(post)
    await db.commit()
    httpcache.clear()
    return {"deleted": post_id}
