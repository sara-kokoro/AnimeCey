"""Demandes de titres faites depuis une fiche TMDB (recherche sans résultat sur le site).

- ``search_requestable`` : résultats TMDB qui ne sont pas déjà dans le catalogue ;
- ``create_request``     : enregistre la demande + la personne à prévenir (e-mail ou Telegram) ;
- ``deliver``            : quand une demande est approuvée / révoquée : message Telegram (avec l'affiche) envoyé
                           DIRECTEMENT à la personne par le compte MTProto ; les e-mails sont rendus à l'admin,
                           qui les envoie lui-même ;
- ``report_text``        : le compte rendu envoyé à l'admin (e-mails à prévenir + message à copier) ;
- ``parse_ids``          : lit « 12 15 18-20 » ou « 12,15 » pour approuver / révoquer en lot.

L'annonce d'une nouvelle demande aux admins passe par l'API HTTP de Telegram : ça marche aussi depuis le site
quand le bot y est désactivé.
"""
from __future__ import annotations

import asyncio
import io
import logging
import re
from datetime import datetime, timezone
from urllib.parse import quote

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from models import Anime
from models_requests import MissingRequest, RequestSubscriber
from services import mtproto_user, tg_http, tmdb
from services.missing_requests import normalize

logger = logging.getLogger(__name__)

POSTER = "https://image.tmdb.org/t/p/w342"
EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s.]{2,}$")
TG_RE = re.compile(r"^@?([A-Za-z][A-Za-z0-9_]{4,31})$")
CHANNELS = ("email", "telegram")  # WhatsApp : bientôt
MILESTONES = (5, 10, 25, 50, 100, 250, 500)

GENRES = {
    28: "Action", 12: "Aventure", 16: "Animation", 35: "Comédie", 80: "Crime", 99: "Documentaire", 18: "Drame",
    10751: "Famille", 14: "Fantastique", 36: "Histoire", 27: "Horreur", 10402: "Musique", 9648: "Mystère",
    10749: "Romance", 878: "Science-fiction", 10770: "Téléfilm", 53: "Thriller", 10752: "Guerre", 37: "Western",
    10759: "Action & Aventure", 10762: "Enfants", 10763: "Actualités", 10764: "Télé-réalité",
    10765: "Science-fiction & Fantastique", 10766: "Feuilleton", 10767: "Talk-show", 10768: "Guerre & Politique",
}


def _year(item: dict) -> int | None:
    d = item.get("release_date") or item.get("first_air_date") or ""
    return int(d[:4]) if d[:4].isdigit() else None


def _title(item: dict) -> str:
    return (item.get("title") or item.get("name") or "").strip()


async def search_requestable(db: AsyncSession, q: str) -> list[dict]:
    results = await tmdb.search(q, db)
    ids = [r["id"] for r in results if r.get("id")]
    if not ids:
        return []
    in_catalog = set((await db.execute(select(Anime.tmdb_id).where(Anime.tmdb_id.in_(ids)))).scalars().all())
    asked = {
        (r.tmdb_id, r.media_type): r
        for r in (await db.execute(select(MissingRequest).where(MissingRequest.tmdb_id.in_(ids)))).scalars().all()
    }
    out: list[dict] = []
    for r in results:
        if r.get("id") in in_catalog or not _title(r):
            continue
        mt = r["media_type"]
        row = asked.get((r["id"], mt))
        out.append(
            {
                "tmdb_id": r["id"],
                "media_type": mt,
                "title": _title(r),
                "year": _year(r),
                "poster_url": f"{POSTER}{r['poster_path']}" if r.get("poster_path") else None,
                "overview": (r.get("overview") or "").strip(),
                "genres": [GENRES[g] for g in (r.get("genre_ids") or []) if g in GENRES][:3],
                "requests": row.count if row and row.status == "open" else 0,
            }
        )
        if len(out) >= 12:
            break
    return out


def _clean_contact(channel: str, contact: str) -> str:
    contact = (contact or "").strip()
    if channel == "email":
        if not EMAIL_RE.match(contact):
            raise ValueError("Adresse e-mail invalide.")
        return contact.lower()
    m = TG_RE.match(contact.removeprefix("https://t.me/").removeprefix("t.me/"))
    if not m:
        raise ValueError("Pseudo Telegram invalide (ex. @monpseudo).")
    return "@" + m.group(1).lower()


async def create_request(
    db: AsyncSession, tmdb_id: int, media_type: str, channel: str, contact: str, user_id: int | None
) -> dict:
    if media_type not in ("movie", "tv"):
        raise ValueError("Type de titre invalide.")
    if channel not in CHANNELS:
        raise ValueError("Ce moyen de notification n'est pas disponible pour le moment.")
    contact = _clean_contact(channel, contact)

    # Les infos viennent de TMDB (jamais du navigateur) : titre, année, résumé, genres, affiche
    d = await tmdb.get_details(tmdb_id, media_type, db)
    title = _title(d)
    if not title:
        raise ValueError("Titre introuvable sur TMDB.")
    now = datetime.now(timezone.utc)
    genres = ", ".join(g["name"] for g in (d.get("genres") or []))[:200] or None

    row = (
        await db.execute(
            select(MissingRequest).where(MissingRequest.tmdb_id == tmdb_id, MissingRequest.media_type == media_type)
        )
    ).scalar_one_or_none()
    announce = False
    if row is None:
        norm = normalize(title)[:80] or f"tmdb {tmdb_id}"
        same_text = (await db.execute(select(MissingRequest).where(MissingRequest.query_norm == norm))).scalar_one_or_none()
        if same_text is not None and same_text.tmdb_id is None:
            row = same_text  # la même recherche tapée en texte : on la complète au lieu de faire un doublon
        else:
            if same_text is not None:
                norm = f"{norm} {media_type} {tmdb_id}"[:120]
            row = MissingRequest(query=title[:120], query_norm=norm, source="site", count=0, first_at=now, last_at=now)
            db.add(row)
        row.tmdb_id, row.media_type = tmdb_id, media_type
        announce = True
    row.year = _year(d)
    row.poster_path = d.get("poster_path")
    row.overview = (d.get("overview") or "").strip() or None
    row.genres = genres
    if row.status != "open":
        row.status = "open"  # redemandé après traitement ou refus : on rouvre
        announce = True
    row.last_at = now
    await db.flush()

    sub = (
        await db.execute(
            select(RequestSubscriber).where(
                RequestSubscriber.request_id == row.id,
                RequestSubscriber.channel == channel,
                RequestSubscriber.contact == contact,
            )
        )
    ).scalar_one_or_none()
    if sub is None:
        db.add(RequestSubscriber(request_id=row.id, channel=channel, contact=contact, user_id=user_id, created_at=now))
        row.count += 1
    else:
        sub.notified_at = None  # redemandé : on le prévient à nouveau
    await db.commit()

    if announce or row.count in MILESTONES:
        await tg_http.notify_admins(
            f"🙋 Nouvelle demande n°{row.id}\n« {title} »{f' ({row.year})' if row.year else ''}"
            f" · {'film' if media_type == 'movie' else 'série'}\n"
            f"Personnes à prévenir : {row.count}\n\n"
            f"Ajoute-le avec /animes ou /movie, puis : /demandefait {row.id}\n"
            f"Pour le refuser : /demandefait revoque {row.id}"
        )

    return {"id": row.id, "title": title}


def _title_link(row: MissingRequest, anime_id: int | None) -> str:
    base = settings.SITE_URL
    return f"{base}/anime/{anime_id}" if anime_id else f"{base}/search?q={quote(row.query)}"


def available_text(row: MissingRequest, link: str) -> str:
    return f"🎉 « {row.query} » est disponible sur Magi-Stream !\n\nRegarde-le ici : {link}"


def refused_text(row: MissingRequest) -> str:
    return f"Désolé, « {row.query} » ne pourra pas être ajouté à Magi-Stream pour le moment. Merci pour ta demande !"


async def _poster_bytes(row: MissingRequest) -> io.BytesIO | None:
    if not row.poster_path:
        return None
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            r = await client.get(f"https://image.tmdb.org/t/p/w500{row.poster_path}")
        if not r.is_success:
            return None
        buf = io.BytesIO(r.content)
        buf.name = "affiche.jpg"
        return buf
    except Exception:  # noqa: BLE001
        return None


async def deliver(db: AsyncSession, row: MissingRequest, available: bool = True) -> dict:
    """Prévient les personnes en attente de cette demande.

    Telegram : message envoyé directement par le compte MTProto, avec l'affiche. Si le compte n'est pas connecté
    ou si l'envoi échoue (pseudo introuvable, vie privée...), la personne est rendue dans « failed » : l'admin la
    contacte à la main. E-mails : jamais envoyés, rendus dans « emails » pour que l'admin les écrive lui-même.
    """
    anime_id = None
    if row.tmdb_id:
        anime_id = (await db.execute(select(Anime.id).where(Anime.tmdb_id == row.tmdb_id))).scalar_one_or_none()
    link = _title_link(row, anime_id)
    text = available_text(row, link) if available else refused_text(row)
    subs = (
        await db.execute(
            select(RequestSubscriber).where(RequestSubscriber.request_id == row.id, RequestSubscriber.notified_at.is_(None))
        )
    ).scalars().all()

    out: dict = {"text": text, "link": link, "sent": [], "failed": [], "emails": []}
    client = mtproto_user.client()
    for sub in subs:
        if sub.channel == "email":
            out["emails"].append(sub.contact)
        elif client is None:
            out["failed"].append((sub.contact, "compte MTProto non connecté"))
            continue
        else:
            try:
                poster = await _poster_bytes(row) if available else None
                if poster is not None:
                    await client.send_photo(sub.contact, poster, caption=text)
                else:
                    await client.send_message(sub.contact, text)
                out["sent"].append(sub.contact)
            except Exception as exc:  # noqa: BLE001 — une personne injoignable ne bloque pas les autres
                logger.warning("Telegram : envoi impossible à %s (%s)", sub.contact, exc)
                reason = type(exc).__name__.replace("_", " ").lower()
                out["failed"].append((sub.contact, reason[:40]))
                continue
            await asyncio.sleep(2)  # espace les envois : le compte n'est pas un robot, Telegram limite le débit
        sub.notified_at = datetime.now(timezone.utc)
    await db.commit()
    return out


def report_text(row: MissingRequest, res: dict, available: bool = True) -> str:
    """Compte rendu pour l'admin : ce qui est parti tout seul, et ce qu'il doit envoyer à la main."""
    head = f"{'✅' if available else '🚫'} n°{row.id} « {row.query} »"
    lines = [head]
    if res["sent"]:
        how = "avec l'affiche" if available else "texte"
        lines.append(f"📨 Telegram envoyé ({how}) : " + ", ".join(res["sent"]))
    for who, why in res["failed"]:
        lines.append(f"⚠️ Telegram impossible : {who} ({why}) → écris-lui à la main")
    if res["emails"]:
        lines.append("📧 À prévenir par e-mail : " + ", ".join(res["emails"]))
        lines.append("Message à envoyer :\n" + res["text"])
    if len(lines) == 1:
        lines.append("Personne à prévenir.")
    return "\n".join(lines)


def parse_ids(args: list[str]) -> list[int]:
    """« 12 15 18-20 » ou « 12,15 » → [12, 15, 18, 19, 20] (sans doublon, 100 au maximum)."""
    out: list[int] = []
    for tok in re.split(r"[\s,;]+", " ".join(args)):
        if not tok:
            continue
        m = re.fullmatch(r"(\d+)-(\d+)", tok)
        if m:
            a, b = int(m.group(1)), int(m.group(2))
            out += list(range(min(a, b), min(max(a, b), min(a, b) + 99) + 1))
        elif tok.isdigit():
            out.append(int(tok))
        else:
            raise ValueError(tok)
    return list(dict.fromkeys(out))[:100]
