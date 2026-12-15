"""Filtre intelligent : note à quel point un fichier de canal correspond à une demande.

Sans base de données ni Telegram (testable seul). Il tolère :
  - accents, majuscules, ponctuation, fautes de frappe (« narcoss », « atack on titan »)
  - mots collés ou séparés (« demonslayer » = « demon slayer »)
  - légendes illisibles : si le parseur n'a pas trouvé de titre, on cherche dans tout le texte du fichier
  - épisodes demandés de plusieurs façons (« narcos s3e4 », « narcos saison 3 épisode 4 vf », « narcos 3x04 »)
  - fichier qui contient plusieurs épisodes (S01E01-E03) ou toute une saison / intégrale
  - langue demandée : VF accepte VF / MULTI / TRUEFRENCH ; une autre langue est proposée mais classée plus bas
Quand rien n'est exact, il propose des titres proches (« tu voulais dire ? ») et les épisodes disponibles.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from difflib import SequenceMatcher

from services.media_name import Release, lang_matches, norm, parse_release, quality_rank

EXACT = 85.0         # à partir de là : « c'est bien ça »
MIN_SCORE = 58.0     # en dessous : ignoré
_STOP = {"the", "a", "an", "le", "la", "les", "l", "de", "des", "du", "un", "une", "et", "and", "of", "d", "s"}


@dataclass(frozen=True)
class Query:
    raw: str
    title_norm: str
    tokens: tuple[str, ...]
    season: int | None = None
    episode: int | None = None
    year: int | None = None
    lang: str | None = None
    movie: bool = False


@dataclass(frozen=True)
class Candidate:
    """Ce qu'on sait d'un fichier (colonnes de ChannelFile)."""
    id: int
    title_norm: str = ""
    search_text: str = ""
    season: int | None = None
    episode: int | None = None
    episode_end: int | None = None
    year: int | None = None
    kind: str | None = None
    language: str | None = None
    languages: str | None = None
    quality: str | None = None
    message_id: int = 0


@dataclass(frozen=True)
class Scored:
    score: float
    exact: bool
    lang_ok: bool = True
    note: str | None = None          # « saison complète », « épisode non précisé »...


def build_query(text: str, season: int | None = None, episode: int | None = None, lang: str | None = None) -> Query:
    r = parse_release(text)
    title = r.title or re.sub(r"\s+", " ", text or "").strip()
    tn = norm(title)
    tokens = tuple(t for t in tn.split() if t not in _STOP) or tuple(tn.split())
    return Query(
        raw=text, title_norm=tn, tokens=tokens,
        season=season if season is not None else r.season,
        episode=episode if episode is not None else r.episode,
        year=r.year, lang=((lang or r.lang or "").upper() or None),
        movie=(r.kind == "movie" or (r.year is not None and not r.is_episodic)),
    )


def title_score(q: str, qtokens: list[str] | tuple[str, ...], name: str) -> float:
    """0 à 100 : à quel point le titre `name` correspond à `q` (déjà normalisés)."""
    if not name or not q:
        return 0.0
    if name == q:
        return 100.0
    if name.startswith(q + " "):
        return 92.0
    if f" {q} " in f" {name} ":
        return 88.0
    if q in name:
        return 82.0
    if name.replace(" ", "") == q.replace(" ", ""):
        return 96.0                                   # « demonslayer » = « demon slayer »
    if len(q) >= 4 and len(name) >= 4:
        nq = q.replace(" ", "")
        if nq and nq in name.replace(" ", "") and len(nq) >= 5:
            return 80.0

    ntokens = name.split()
    total = 0.0
    for t in qtokens:
        best = 0.0
        for w in ntokens:
            if w == t:
                best = 1.0
                break
            if len(t) >= 2 and w.startswith(t):
                best = max(best, 0.9)
            elif len(t) >= 3 and t in w:
                best = max(best, 0.8)
            elif len(t) >= 3 and abs(len(t) - len(w)) <= 2:
                r = SequenceMatcher(None, t, w).ratio()
                if r >= 0.75:
                    best = max(best, r * 0.9)
        if best == 0.0:
            total = -1.0
            break
        total += best
    if total >= 0:
        return 60.0 + 20.0 * (total / max(len(qtokens), 1))

    if len(q) >= 4:                                   # faute de frappe sur l'ensemble
        sm = SequenceMatcher(None, q, name)
        if sm.real_quick_ratio() >= 0.7 and sm.quick_ratio() >= 0.7:
            r = sm.ratio()
            if r >= 0.78:
                return 50.0 + 30.0 * r
    return 0.0


def coverage_score(qtokens: tuple[str, ...], search_text: str) -> float:
    """Pour les fichiers dont le titre est illisible : tous les mots de la demande sont-ils dans le texte du fichier ?"""
    if not qtokens or not search_text:
        return 0.0
    words = search_text.split()
    padded = f" {search_text} "
    found = 0
    for t in qtokens:
        if f" {t} " in padded or (len(t) >= 3 and any(w.startswith(t) for w in words)):
            found += 1
        elif len(t) >= 4 and any(abs(len(t) - len(w)) <= 2 and SequenceMatcher(None, t, w).ratio() >= 0.8 for w in words):
            found += 1
    ratio = found / len(qtokens)
    if ratio == 1.0:
        return 84.0 if len(qtokens) >= 2 or len(qtokens[0]) >= 5 else 70.0
    if ratio >= 0.67 and len(qtokens) >= 3:
        return 62.0
    return 0.0


def _as_release(c: Candidate) -> Release:
    langs = tuple(x for x in (c.languages or "").split(",") if x)
    return Release(languages=langs, lang=c.language)


def score_candidate(q: Query, c: Candidate) -> Scored | None:
    """None = à écarter. Sinon une note ; `exact` quand c'est bien le titre ET l'épisode demandés."""
    s = 0.0
    if c.title_norm:
        s = title_score(q.title_norm, q.tokens, c.title_norm)
    s = max(s, coverage_score(q.tokens, c.search_text))
    if s < MIN_SCORE:
        return None

    note = None
    # ── saison / épisode demandés ──
    if q.season is not None or q.episode is not None:
        pack = c.kind == "pack"
        want_s = q.season if q.season is not None else (1 if q.episode is not None else None)
        if c.season is not None and want_s is not None and c.season != want_s:
            if not pack:
                return Scored(0.0, False, True, "season_mismatch")
        if q.episode is not None:
            if c.episode is None:
                if pack or c.kind == "pack":
                    s -= 12
                    note = "saison complète"
                elif c.kind in ("movie",):
                    return Scored(0.0, False, True, "episode_mismatch")
                else:
                    s -= 18
                    note = "épisode non précisé"
            else:
                last = c.episode_end or c.episode
                if not (c.episode <= q.episode <= last):
                    return Scored(0.0, False, True, "episode_mismatch")
                if c.season is None and want_s not in (None, 1):
                    s -= 15
        elif c.season is None and q.season not in (None, 1):
            s -= 10
    elif q.movie and (c.episode is not None or c.season is not None):
        s -= 12                                       # on cherche un film : on préfère les fichiers sans épisode
    elif not q.movie and c.kind == "movie" and q.title_norm and s < 92:
        s -= 3

    # ── année ──
    if q.year and c.year:
        s += 4 if q.year == c.year else -25
    # ── langue ──
    lang_ok = lang_matches(q.lang, _as_release(c))
    if not lang_ok:
        s -= 12
    s += quality_rank(c.quality) * 0.4               # départage deux fichiers identiques
    s = max(0.0, min(100.0, s))
    if s < MIN_SCORE:
        return None
    return Scored(round(s, 1), s >= EXACT, lang_ok, note)


@dataclass
class Ranking:
    hits: list[tuple[Candidate, Scored]] = field(default_factory=list)
    suggestions: list[str] = field(default_factory=list)      # titres proches, jamais exacts
    available: list[tuple[int | None, int | None]] = field(default_factory=list)   # (saison, épisode) existants du bon titre
    exact: bool = False


def rank(q: Query, candidates: list[Candidate], titles: dict[int, str] | None = None, limit: int = 10) -> Ranking:
    """Classe les candidats. `titles` : id -> titre d'affichage, pour les suggestions."""
    out = Ranking()
    near: dict[str, float] = {}
    avail: set[tuple[int | None, int | None]] = set()
    for c in candidates:
        sc = score_candidate(q, c)
        if sc is None:
            continue
        if sc.score == 0.0 and sc.note in ("season_mismatch", "episode_mismatch"):
            # bon titre, mauvais épisode : on retient ce qui existe pour répondre « il y a S03E01 à S03E10 »
            if title_score(q.title_norm, q.tokens, c.title_norm) >= EXACT or coverage_score(q.tokens, c.search_text) >= EXACT - 1:
                avail.add((c.season, c.episode))
            continue
        out.hits.append((c, sc))
    out.hits.sort(key=lambda x: (not x[1].exact, -x[1].score, not x[1].lang_ok, -quality_rank(x[0].quality), -x[0].message_id))
    out.exact = any(sc.exact for _, sc in out.hits)
    if not out.exact:
        for c, sc in out.hits:
            label = (titles or {}).get(c.id) or c.title_norm
            if label and sc.score > near.get(label, 0):
                near[label] = sc.score
        out.suggestions = [t for t, _ in sorted(near.items(), key=lambda kv: -kv[1])][:5]
    out.available = sorted(avail, key=lambda se: (se[0] or 0, se[1] or 0))[:200]
    if not out.hits:
        out.suggestions = _loose_suggestions(q, candidates, titles)
    out.hits = out.hits[:limit]
    return out


def _loose_suggestions(q: Query, candidates: list[Candidate], titles: dict[int, str] | None) -> list[str]:
    """« Tu voulais dire ? » : titres qui ressemblent un peu à la demande (jamais présentés comme un résultat)."""
    if len(q.title_norm) < 3:
        return []
    best: dict[str, float] = {}
    for c in candidates:
        name = c.title_norm
        if not name or name in best and best[name] >= 1.0:
            continue
        ntoks = set(name.split())
        overlap = len(set(q.tokens) & ntoks) / max(len(q.tokens), 1)
        shares_word = any(len(t) >= 4 and t in ntoks for t in q.tokens)
        ratio = SequenceMatcher(None, q.title_norm, name).ratio()
        score = max(ratio, overlap if shares_word else 0.0)
        if score >= 0.5:
            label = (titles or {}).get(c.id) or name
            best[label] = max(best.get(label, 0.0), score)
    return [t for t, _ in sorted(best.items(), key=lambda kv: -kv[1])][:5]
