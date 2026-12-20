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
import html
import io
import logging
import re
import unicodedata
from datetime import datetime, timezone
from difflib import SequenceMatcher
from urllib.parse import quote

import httpx
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from models import Anime
from models_requests import MissingRequest, RequestSubscriber
from services import mtproto_user, tg_http, tmdb
from services.missing_requests import normalize

logger = logging.getLogger(__name__)

POSTER = "https://image.tmdb.org/t/p/w342"
POSTER_BIG = "https://image.tmdb.org/t/p/w500"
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


def _norm(t: str) -> str:
    t = unicodedata.normalize("NFD", t or "")
    t = "".join(c for c in t if unicodedata.category(c) != "Mn").lower()
    return re.sub(r"[^a-z0-9 ]+", " ", t).strip()


def _variants(q: str) -> list[str]:
    """La recherche telle quelle, puis des versions plus courtes qui rattrapent une faute de frappe."""
    n = _norm(q)
    out = [q.strip()]
    if len(n) >= 5:
        out.append(n[:-1])  # faute sur la dernière lettre : « naruro »
    words = n.split()
    if len(words) >= 2 and len(words[0]) >= 3:
        out.append(words[0])  # « one pece » → « one », classé ensuite par ressemblance
    return list(dict.fromkeys(v for v in out if v))[:3]


def _ratio(qn: str, item: dict) -> float:
    best = 0.0
    for name in (_title(item), item.get("original_title") or item.get("original_name") or ""):
        nn = _norm(name)
        if not nn:
            continue
        r = SequenceMatcher(None, qn, nn).ratio()
        if qn and qn in nn:
            r = max(r, 0.8)
        best = max(best, r)
    return best


async def search_requestable(db: AsyncSession, q: str) -> list[dict]:
    """Titres TMDB proches de la recherche, absents du catalogue. Tolère les fautes d'orthographe."""
    qn = _norm(q)
    trusted: list[dict] = []   # résultats TMDB de la recherche exacte (dans l'ordre de TMDB)
    extras: list[dict] = []    # rattrapés par une version plus courte, gardés s'ils ressemblent assez
    seen: set[tuple[str, int]] = set()
    for i, variant in enumerate(_variants(q)):
        if i > 0 and len(trusted) >= 8:
            break
        try:
            found = await tmdb.search(variant, db)
        except Exception:  # noqa: BLE001
            continue
        for r in found:
            key = (r.get("media_type") or "", r.get("id") or 0)
            if not r.get("id") or key in seen:
                continue
            seen.add(key)
            if i == 0:
                trusted.append(r)
            elif _ratio(qn, r) >= 0.55:
                extras.append(r)
    extras.sort(key=lambda r: -_ratio(qn, r))
    results = trusted + extras

    ids = [r["id"] for r in results]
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


async def _subscriber_total(db: AsyncSession, request_id: int) -> int:
    """Nombre de personnes inscrites à cette demande (tous canaux)."""
    return (
        await db.execute(select(func.count(RequestSubscriber.id)).where(RequestSubscriber.request_id == request_id))
    ).scalar_one()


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
    row.orig_lang = (d.get("original_language") or None)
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
    else:
        sub.notified_at = None  # redemandé : on le prévient à nouveau
    await db.flush()
    # Le compteur d'une demande TMDB = le nombre réel de personnes inscrites (et pas les recherches tapées à la main)
    row.count = await _subscriber_total(db, row.id)
    await db.commit()

    if announce or row.count in MILESTONES:
        await send_card(db, row)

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


def _esc(text: str | None) -> str:
    return html.escape(text or "", quote=False)


def _short(text: str, limit: int) -> str:
    text = " ".join((text or "").split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def report_text(row: MissingRequest, res: dict, available: bool = True, auto: bool = False) -> str:
    """Compte rendu (HTML) pour l'admin : ce qui est parti tout seul, et ce qu'il doit envoyer à la main."""
    mark = "✅" if available else "🚫"
    state = "approuvée" if available else "refusée"
    lines = [f"{mark} <b>{_esc(row.query)}</b> · n°{row.id} · {state}" + (" automatiquement" if auto else "")]
    if auto:
        lines.append("<i>Le titre vient d'arriver dans le catalogue.</i>")
    if res["sent"]:
        how = "avec l'affiche" if available else "texte"
        lines += ["", f"📨 <b>Telegram envoyé</b> ({how}) · {len(res['sent'])}", "   " + ", ".join(_esc(x) for x in res["sent"])]
    if res["failed"]:
        lines += ["", "⚠️ <b>Telegram impossible</b> · écris-leur à la main"]
        lines += [f"   {_esc(who)} <i>({_esc(why)})</i>" for who, why in res["failed"]]
    if res["emails"]:
        lines += ["", f"📧 <b>À prévenir par e-mail</b> · {len(res['emails'])}"]
        lines += [f"   <code>{_esc(m)}</code>" for m in res["emails"]]
        if len(res["emails"]) > 1:
            lines += ["", "📋 Pour tous d'un coup :", "<code>" + _esc(", ".join(res["emails"])) + "</code>"]
    if res["emails"] or res["failed"]:
        lines += ["", "✉️ <b>Message à envoyer</b>", "<pre>" + _esc(res["text"]) + "</pre>"]
    if not (res["sent"] or res["failed"] or res["emails"]):
        lines += ["", "Personne à prévenir."]
    return "\n".join(lines)


# ───────────────────────── La carte « demande » du bot ─────────────────────────
#
# Une affiche, les infos clés, les gens à contacter et les boutons. Le même message sert à tout :
# créer la fiche, envoyer les épisodes, approuver, refuser. Les clics sont traités dans bot/handlers/demandes.py.

SHOWN = 6  # contacts affichés dans la carte (le bouton « Tous les contacts » donne la suite)


def is_anime(row: MissingRequest) -> bool:
    """Animation japonaise (même règle que le catalogue : « anime » = animé japonais).

    Les demandes d'avant l'ajout de la langue d'origine : animation = anime, comme avant.
    """
    return "Animation" in (row.genres or "") and (row.orig_lang in (None, "ja"))


def command_for(row: MissingRequest) -> str:
    """Commande pour envoyer les fichiers : « anime » = série d'animation japonaise ; « movie » = tout film
    (même d'animation) et les séries en prise de vue réelle. /movie et /anime ne se comportent pas pareil."""
    return "anime" if row.media_type == "tv" and is_anime(row) else "movie"


def kind_label(row: MissingRequest) -> tuple[str, str]:
    """(icône, nom du type) d'après TMDB : 🎌 Anime, 🎬 Film, 📺 Série, 🎌 Anime · Film (film d'animation japonais)."""
    if row.media_type not in ("movie", "tv"):
        return "🔎", "Recherche"
    if is_anime(row):
        return "🎌", "Anime · Film" if row.media_type == "movie" else "Anime"
    return ("🎬", "Film") if row.media_type == "movie" else ("📺", "Série")


def _btn(text: str, data: str) -> dict:
    return {"text": text, "callback_data": data}


async def contacts(db: AsyncSession, request_id: int, only_waiting: bool = True) -> tuple[list[str], list[str]]:
    """(@pseudos Telegram, e-mails) des personnes de cette demande."""
    q = select(RequestSubscriber).where(RequestSubscriber.request_id == request_id).order_by(RequestSubscriber.created_at)
    if only_waiting:
        q = q.where(RequestSubscriber.notified_at.is_(None))
    subs = (await db.execute(q)).scalars().all()
    return (
        [s.contact for s in subs if s.channel == "telegram"],
        [s.contact for s in subs if s.channel == "email"],
    )


async def build_card(db: AsyncSession, row: MissingRequest, confirm: str | None = None) -> tuple[str, dict]:
    """(légende HTML ≤ 1024 caractères, clavier). ``confirm`` : « no » (refuser ?) ou « ok » (approuver sans fiche ?)."""
    tg, mails = await contacts(db, row.id, only_waiting=row.status == "open")
    anime_id = None
    if row.tmdb_id:
        anime_id = (await db.execute(select(Anime.id).where(Anime.tmdb_id == row.tmdb_id))).scalar_one_or_none()
    icon, name = kind_label(row)
    kind = f"{icon} {name}"
    badge = {"done": " · ✅ Traitée", "refused": " · 🚫 Refusée"}.get(row.status, "")
    head = [f"🙋 <b>Demande n°{row.id}</b> · {kind}{badge}"]
    if confirm == "no":
        head = ["⚠️ <b>Refuser cette demande ?</b>", "Les personnes en attente seront prévenues.", ""] + head
    elif confirm == "ok":
        head = ["⚠️ <b>Ce titre n'est pas encore dans le catalogue.</b>", "Approuver quand même ?", ""] + head

    body = ["", f"<b>{_esc(row.query)}</b>" + (f" ({row.year})" if row.year else "")]
    if row.genres:
        body.append(" · ".join(g.strip() for g in row.genres.split(",") if g.strip()))
    if anime_id:
        body.append(f"📄 <b>Fiche n°{anime_id}</b> · envoi : <code>/{command_for(row)} {anime_id}</code>")

    waiting = len(tg) + len(mails)

    def render(n: int) -> list[str]:
        who = (
            [f"👥 <b>{waiting} personne{'s' if waiting > 1 else ''}</b> {'attendent' if waiting > 1 else 'attend'} ce titre"]
            if row.tmdb_id
            else [f"🔎 Cherché <b>{row.count} fois</b> sur le site"]
        )
        if tg:
            who.append("✈️ " + ", ".join(_esc(x) for x in tg[:n]) + (f" +{len(tg) - n}" if len(tg) > n else ""))
        if mails:
            who.append("📧 " + ", ".join(f"<code>{_esc(x)}</code>" for x in mails[:n]) + (f" +{len(mails) - n}" if len(mails) > n else ""))
        return who

    synopsis = ["", f"<i>{_esc(_short(row.overview or '', 230))}</i>"] if row.overview else []
    n = SHOWN
    while True:
        text = "\n".join(head + body + synopsis + [""] + render(n))
        if len(text) <= 1000 or n == 0:
            break
        n = max(0, n - 2) if n > 2 else 0
        if n == 0 and len(text) > 1000:
            synopsis = ["", f"<i>{_esc(_short(row.overview or '', 100))}</i>"] if row.overview else []
    truncated = len(tg) > n or len(mails) > n

    rows: list[list[dict]] = []
    if confirm == "no":
        rows.append([_btn("🚫 Oui, refuser", f"rq:nof:{row.id}"), _btn("↩️ Non", f"rq:card:{row.id}")])
    elif confirm == "ok":
        rows.append([_btn("✅ Oui, approuver", f"rq:okf:{row.id}"), _btn("↩️ Non", f"rq:card:{row.id}")])
    elif row.status == "open":
        if row.tmdb_id and anime_id:
            rows.append([_btn(f"🎯 Envoyer les épisodes · fiche n°{anime_id}", f"rq:target:{row.id}")])
        elif row.tmdb_id:
            rows.append([_btn("➕ Créer le contenu", f"rq:create:{row.id}")])
        rows.append([_btn("✅ Approuver", f"rq:ok:{row.id}"), _btn("🚫 Refuser", f"rq:no:{row.id}")])
        if truncated:
            rows.append([_btn("👥 Tous les contacts", f"rq:contacts:{row.id}")])
        rows.append([_btn("🔄 Actualiser", f"rq:card:{row.id}")])
    else:
        rows.append([_btn("↩️ Rouvrir la demande", f"rq:reopen:{row.id}")])
    return text, {"inline_keyboard": rows}


async def send_card(db: AsyncSession, row: MissingRequest) -> None:
    """Envoie la carte (affiche + infos + boutons) à tous les admins."""
    text, kb = await build_card(db, row)
    photo = f"{POSTER_BIG}{row.poster_path}" if row.poster_path else None
    await tg_http.notify_admins(text, photo_url=photo, keyboard=kb)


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
