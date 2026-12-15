"""Lit n'importe quelle légende ou nom de fichier Telegram (animés, films, séries, kdrama, cartoons).

Chaque format reconnu est une « variable » déclarée dans le registre VARIABLES (plus de 80, voir
docs/FORMATS-LEGENDES.md). Exemples compris :

  [@filmserieszonepremium] Narcos.S03E01.MULTi.1080p.BluRay.5.1.x265-R3MiX.mkv.mkv
  [SubsPlease] Sousou no Frieren - 04 (1080p) [A1B2C3D4].mkv
  𝐍𝐚𝐫𝐜𝐨𝐬 Saison 3 Épisode 4 VOSTFR 1080p
  Les Carnets de l'Apothicaire 2ème saison ep 07 VF
  Squid Game 1x03 FRENCH WEB-DL
  Oppenheimer (2023) TRUEFRENCH 2160p UHD REMUX HDR
  도깨비 Goblin 16화 KOR
  進撃の巨人 第3期 第12話

Rien ne lève d'exception : une légende illisible donne simplement un résultat vide (confiance basse).
Le module est volontairement sans dépendance (ni base de données, ni Telegram) : il se teste seul.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field


# ════════════════════════════════════════════════════════════════════════════
#  Registre des variables
# ════════════════════════════════════════════════════════════════════════════

@dataclass(frozen=True)
class Var:
    name: str            # identifiant stable
    group: str           # sxe, season, part, episode, kind, year, lang, quality, source, codec, audio, tag, junk
    rx: re.Pattern
    value: str | None = None   # valeur normalisée (langue, résolution, source...)
    example: str = ""          # exemple de texte reconnu (sert à la doc et aux tests)


VARIABLES: list[Var] = []

_B = r"(?<![A-Za-z0-9])"   # début de mot
_E = r"(?![A-Za-z0-9])"    # fin de mot
_EP = r"(?:épisodes?|episodes?|éps?|eps?|ép|ep)"   # « épisode », « ep », « ép. »


def _v(name: str, group: str, pattern: str, value: str | None = None, example: str = "") -> None:
    VARIABLES.append(Var(name, group, re.compile(pattern, re.I), value, example))


# ── Saison + épisode ensemble (du plus précis au plus général) ───────────────
_v("sxe_multi_e", "sxe", rf"{_B}s(?P<s>\d{{1,2}})\s?e(?P<e>\d{{1,4}})\s?[-+&~]?\s?e(?P<e2>\d{{1,4}}){_E}", example="S01E01E02 · S01E01-E03")
_v("sxe_multi_dash", "sxe", rf"{_B}s(?P<s>\d{{1,2}})\s?e(?P<e>\d{{1,4}})\s?[-~]\s?(?P<e2>\d{{1,4}}){_E}", example="S01E01-03")
_v("sxe_part", "sxe", rf"{_B}s(?P<s>\d{{1,2}})\s?(?:partie|part|pt|cour|p)\s?(?P<p>\d)\s?(?:e|{_EP})\s?(?P<e>\d{{1,4}}){_E}", example="S02P1E03 · S02 Partie 2 Ep 03")
_v("sxe_std", "sxe", rf"{_B}s(?P<s>\d{{1,2}})\s?e(?P<e>\d{{1,4}})(?:v\d)?{_E}", example="S03E01 · S3E1 · S03 E01")
_v("sxe_x", "sxe", r"(?<![A-Za-z0-9])(?P<s>\d{1,2})x(?P<e>\d{2,3})(?![0-9p])", example="3x04")
_v("sxe_dotted", "sxe", rf"{_B}s(?P<s>\d{{1,2}})\.(?P<e>\d{{2,3}}){_E}", example="S03.04")
_v("sxe_jp", "sxe", r"第\s?(?P<s>\d{1,2})\s?期\s*第?\s?(?P<e>\d{1,4})\s?話", example="第3期 第12話")
_v("sxe_word_fr", "sxe", rf"{_B}(?:saison|staffel|temporada|stagione)\s?(?P<s>\d{{1,2}})\s*[-–,/·:]?\s*(?:épisode|episode)\s?(?P<e>\d{{1,4}}){_E}", example="Saison 3 Épisode 4")
_v("sxe_word_en", "sxe", rf"{_B}season\s?(?P<s>\d{{1,2}})\s*[-–,/·:]?\s*(?:episode|ep)\.?\s?(?P<e>\d{{1,4}}){_E}", example="Season 3 Episode 4")
_v("sxe_word_short", "sxe", rf"{_B}(?:saison|season)\s?(?P<s>\d{{1,2}})\s*[-–,/·:]?\s*(?:éps?|eps?|ép|e)\.?\s?(?P<e>\d{{1,4}}){_E}", example="Saison 3 Ép.4")
_v("sxe_ordinal_fr", "sxe", rf"{_B}(?P<s>\d{{1,2}})\s?(?:ème|eme|ère|ere|è|e)\s+saison\s*[-–,/·:]?\s*{_EP}\.?\s?(?P<e>\d{{1,4}}){_E}", example="2ème saison ep 07")
_v("sxe_ordinal_en", "sxe", rf"{_B}(?P<s>\d{{1,2}})\s?(?:st|nd|rd|th)\s+season\s*[-–,/·:]?\s*{_EP}\.?\s?(?P<e>\d{{1,4}}){_E}", example="2nd season episode 7")
_v("sxe_season_dash_num", "sxe", rf"{_B}(?:saison|season|s)\s?(?P<s>\d{{1,2}})\s*[-–—]\s*(?P<e>\d{{1,3}}){_E}", example="Saison 3 - 04")
_v("sxe_season_then_num", "sxe", rf"{_B}(?:saison|season|s)\s?(?P<s>\d{{1,2}})\s+(?P<e>\d{{1,3}}){_E}", example="Saison 02 10 VOSTFR")

# ── Saison seule ─────────────────────────────────────────────────────────────
_ORD_FR = {"premiere": 1, "première": 1, "deuxieme": 2, "deuxième": 2, "seconde": 2, "second": 2, "troisieme": 3, "troisième": 3,
           "quatrieme": 4, "quatrième": 4, "cinquieme": 5, "cinquième": 5, "sixieme": 6, "sixième": 6, "septieme": 7, "septième": 7,
           "huitieme": 8, "huitième": 8, "neuvieme": 9, "neuvième": 9, "dixieme": 10, "dixième": 10}
_ORD_EN = {"first": 1, "second": 2, "third": 3, "fourth": 4, "fifth": 5, "sixth": 6, "seventh": 7, "eighth": 8, "ninth": 9, "tenth": 10}
_ROMAN = {"i": 1, "ii": 2, "iii": 3, "iv": 4, "v": 5, "vi": 6, "vii": 7, "viii": 8, "ix": 9, "x": 10}

_v("season_range_s", "season", rf"{_B}s(?P<s>\d{{1,2}})\s?[-–~]\s?s(?P<s2>\d{{1,2}}){_E}", example="S01-S03")
_v("season_range_word", "season", rf"{_B}(?:saisons?|seasons?)\s?(?P<s>\d{{1,2}})\s?(?:à|a|to|[-–~])\s?(?P<s2>\d{{1,2}}){_E}", example="Saisons 1 à 3")
_v("season_jp", "season", r"第?\s?(?P<s>\d{1,2})\s?期", example="第3期")
_v("season_ordinal_word_fr", "season", rf"{_B}(?P<w>premi[eè]re|deuxi[eè]me|seconde|second|troisi[eè]me|quatri[eè]me|cinqui[eè]me|sixi[eè]me|septi[eè]me|huiti[eè]me|neuvi[eè]me|dixi[eè]me)\s+saison{_E}", example="deuxième saison")
_v("season_ordinal_word_en", "season", rf"{_B}(?P<w>first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+season{_E}", example="second season")
_v("season_ordinal_fr_num", "season", rf"{_B}(?P<s>\d{{1,2}})\s?(?:ème|eme|ère|ere|è|e)\s+saison{_E}", example="3ème saison")
_v("season_ordinal_en_num", "season", rf"{_B}(?P<s>\d{{1,2}})\s?(?:st|nd|rd|th)\s+season{_E}", example="3rd season")
_v("season_roman", "season", rf"{_B}(?:saison|season)\s?(?P<r>x|ix|viii|vii|vi|v|iv|iii|ii|i){_E}", example="Season III")
_v("season_final", "season", rf"{_B}(?:(?:final|last|derni[eè]re|ultime)\s+(?:season|saison)|(?:season|saison)\s+(?:finale|final)){_E}", example="Final Season")
_v("season_word", "season", rf"{_B}(?:saison|season|staffel|temporada|stagione|série|serie)\s?(?P<s>\d{{1,2}}){_E}", example="Saison 3 · Season 03")
_v("season_s", "season", rf"{_B}s(?P<s>\d{{1,2}}){_E}", example="S03")

# ── Partie / cour ────────────────────────────────────────────────────────────
_v("part_word", "part", rf"{_B}(?:partie|part|pt|cour)\s?(?P<p>\d){_E}", example="Partie 2 · Cour 2 · Pt2")
_v("part_p", "part", rf"{_B}p\s?(?P<p>\d){_E}", example="S02 Ep01 P2 (seulement après un épisode)")

# ── Épisode seul (du plus précis au plus général) ────────────────────────────
_v("ep_range_word", "episode", rf"{_B}{_EP}\.?\s?(?P<e>\d{{1,4}})\s?(?:[-~à&+]|to)\s?(?P<e2>\d{{1,4}}){_E}", example="Episodes 01-12 · Ep 1 à 5")
_v("ep_word_full", "episode", rf"{_B}(?:épisode|episode)\.?\s?(?:n°|no\.?|#)?\s?(?P<e>\d{{1,4}}){_E}", example="Épisode 04 · Episode n°4")
_v("ep_abbr", "episode", rf"{_B}(?:éps?|eps?|ép)\.?\s?(?:n°|no\.?|#)?\s?(?P<e>\d{{1,4}}){_E}", example="Ep04 · Ép. 4 · EP.04")
_v("ep_nth_fr", "episode", rf"{_B}(?P<e>\d{{1,4}})\s?(?:ème|eme|è|e)\s+(?:épisode|episode){_E}", example="4ème épisode")
_v("ep_nth_en", "episode", rf"{_B}(?P<e>\d{{1,4}})\s?(?:st|nd|rd|th)\s+episode{_E}", example="4th episode")
_v("ep_numero", "episode", rf"{_B}(?:n°|no\.?|numéro|numero)\s?(?P<e>\d{{1,4}}){_E}", example="n°4")
_v("ep_slash_total", "episode", r"(?<![0-9/])(?P<e>\d{1,3})\s?/\s?(?P<t>\d{1,3})(?![0-9/])", example="04/12")
_v("ep_word_total", "episode", rf"{_B}(?P<e>\d{{1,3}})\s(?:sur|of)\s(?P<t>\d{{1,3}}){_E}", example="04 sur 12 · 04 of 12")
_v("ep_jp", "episode", r"第?\s?(?P<e>\d{1,4})\s?話", example="第12話 · 12話")
_v("ep_cn", "episode", r"第\s?(?P<e>\d{1,4})\s?集", example="第12集")
_v("ep_kr", "episode", r"(?P<e>\d{1,4})\s?(?:화|회)", example="16화 · 16회")
_v("ep_ru", "episode", rf"{_B}(?:серия|серии)\s?(?P<e>\d{{1,4}}){_E}", example="серия 4")
_v("ep_E", "episode", rf"{_B}e(?P<e>\d{{1,4}})(?:v\d)?{_E}", example="E04 · E04v2")
_v("ep_hash", "episode", r"(?<![A-Za-z0-9])#(?P<e>\d{1,4})(?![A-Za-z0-9])", example="#04")
_v("ep_version", "episode", rf"{_B}(?P<e>\d{{1,4}})v[2-9]{_E}", example="04v2")
_v("ep_dash_num", "episode", r"(?:^|\s)[-–—]\s?(?P<e>\d{1,4})(?:v\d)?(?=\s|$|\(|\[)", example="Titre - 04 (fansub)")
_v("ep_brackets_num", "episode", r"(?<=[\[(])\s?(?P<e>\d{1,4})\s?(?=[\])])", example="Titre [04] · Titre (04)")
_v("ep_leading_num", "episode", r"^\s*(?P<e>\d{1,4})\s*[-–.)]\s+(?=\D)", example="05 - Titre")

# ── Nature du contenu ────────────────────────────────────────────────────────
_v("kind_film", "kind", rf"{_B}(?:films?|movies?|long[- ]m[ée]trages?){_E}(?:\s*(?P<n>\d{{1,2}}){_E})?", "movie", "Film · Movie 2")
_v("kind_ova", "kind", rf"{_B}(?:oavs?|ovas?|oads?|onas?){_E}(?:\s*(?P<n>\d{{1,2}}){_E})?", "ova", "OAV · OVA 2")
_v("kind_special", "kind", rf"{_B}(?:specials?|spéciaux|spécial|speciaux|hors[\s-]*s[ée]rie){_E}(?:\s*(?P<n>\d{{1,2}}){_E})?", "special", "Spécial · Hors-série")
_v("kind_recap", "kind", rf"{_B}(?:r[ée]caps?|r[ée]capitulatif|r[ée]sum[ée]){_E}", "recap", "Récap")
_v("kind_bonus", "kind", rf"{_B}(?:bonus|extras?|making[- ]of|behind[- ]the[- ]scenes|interviews?){_E}", "bonus", "Bonus · Making of")
_v("kind_saga", "kind", rf"{_B}saga\s?(?P<n>\d{{1,2}}){_E}(?:\s*\([^)]*\))?", "saga", "Saga 1 (East Blue)")
_v("kind_arc", "kind", rf"{_B}arc\s?(?P<n>\d{{1,2}}){_E}(?:\s*\([^)]*\))?", "arc", "Arc 3 (Pays des Vagues)")
_v("kind_pack", "kind", rf"{_B}(?:int[ée]grale|complete|compl[eè]te?|batch|pack|full[ .-]?season|saison[ .-]?compl[eè]te|complete[ .-]?series){_E}", "pack", "Intégrale · Complete · Batch")
_v("kind_trailer", "kind", rf"{_B}(?:trailer|teaser|bande[ .-]?annonce|promo|pv\s?\d*){_E}", "trailer", "Bande-annonce · Trailer · PV")
_v("kind_sample", "kind", rf"{_B}(?:sample|[ée]chantillon){_E}", "sample", "Sample")
_v("kind_creditless", "kind", rf"{_B}(?:ncop|nced|creditless|clean[ .-]?(?:opening|ending)){_E}", "creditless", "NCOP · NCED")

# ── Année ────────────────────────────────────────────────────────────────────
_v("year_range", "year", r"(?<![0-9])(?P<y>(?:19|20)\d\d)\s?[-–]\s?(?:19|20)\d\d(?![0-9p])", example="2019-2021")
_v("year_paren", "year", r"\(\s?(?P<y>(?:19|20)\d\d)\s?\)", example="(2023)")
_v("year_bracket", "year", r"\[\s?(?P<y>(?:19|20)\d\d)\s?\]", example="[2023]")
_v("year_plain", "year", r"(?<![0-9])(?P<y>19[3-9]\d|20[0-3]\d)(?![0-9pPiI])", example="Oppenheimer 2023 TRUEFRENCH")

# ── Langue (toutes les langues trouvées sont gardées) ────────────────────────
_v("lang_vostfr", "lang", rf"{_B}vostfr{_E}", "VOSTFR", "VOSTFR")
_v("lang_vost", "lang", rf"{_B}vost{_E}", "VOSTFR", "VOST")
_v("lang_vosta", "lang", rf"{_B}vosta{_E}", "VOSTFR", "VOSTA")
_v("lang_subfrench", "lang", rf"{_B}(?:sub[ .-]?fr(?:ench|an[cç]ais)?|stfr|vo[ .-]?stfr){_E}", "VOSTFR", "SUBFRENCH · STFR")
_v("lang_sous_titres", "lang", rf"{_B}sous[ .-]?titr[ée]s?(?:\s+fran[cç]ais)?{_E}", "VOSTFR", "Sous-titré français")
_v("lang_vff", "lang", rf"{_B}vff{_E}", "VF", "VFF")
_v("lang_vfq", "lang", rf"{_B}vfq{_E}", "VF", "VFQ")
_v("lang_vfi", "lang", rf"{_B}vfi{_E}", "VF", "VFI")
_v("lang_vf2", "lang", rf"{_B}vf2{_E}", "VF", "VF2")
_v("lang_vof", "lang", rf"{_B}vof{_E}", "VF", "VOF")
_v("lang_truefrench", "lang", rf"{_B}true[ .-]?french{_E}", "VF", "TRUEFRENCH")
_v("lang_french", "lang", rf"{_B}(?:french|fran[cç]ais|version[ .-]fran[cç]aise|vfr){_E}", "VF", "FRENCH · Français")
_v("lang_vf", "lang", rf"{_B}vf{_E}", "VF", "VF")
_v("lang_multi", "lang", rf"{_B}multi(?:[ .-]?(?:vf[fq2i]?|vo|vostfr|lang(?:ues?)?|audio|subs?)){{0,3}}{_E}", "MULTI", "MULTi · MULTI-VF2")
_v("lang_dual", "lang", rf"{_B}dual(?:[ .-]?audio)?{_E}", "DUAL", "DUAL AUDIO")
_v("lang_vo", "lang", rf"{_B}(?:vo|version[ .-]originale){_E}", "VO", "VO")
_v("lang_eng", "lang", rf"{_B}(?:eng|english|anglais|vosten|en[ .-]?sub){_E}", "EN", "ENG · ENGLISH")
_v("lang_jap", "lang", rf"{_B}(?:jap|jpn|japanese|japonais|jp[ .-]?audio){_E}", "JA", "JAP · JPN")
_v("lang_kor", "lang", rf"{_B}(?:kor|korean|cor[ée]en){_E}", "KO", "KOR · Korean")
_v("lang_esp", "lang", rf"{_B}(?:esp|spanish|latino|castellano|espagnol){_E}", "ES", "ESP · LATINO")
_v("lang_ita", "lang", rf"{_B}(?:ita|italian|italien){_E}", "IT", "ITA")
_v("lang_ger", "lang", rf"{_B}(?:ger|german|allemand|deutsch){_E}", "DE", "GER · GERMAN")
_v("lang_ara", "lang", rf"{_B}(?:arabic|arabe|arab){_E}", "AR", "ARABIC")

# ── Qualité ──────────────────────────────────────────────────────────────────
_v("q_wxh", "quality", r"(?<![0-9])(?P<w>\d{3,4})\s?x\s?(?P<h>\d{3,4})(?![0-9])", None, "1920x1080")
_v("q_2160", "quality", rf"{_B}(?:2160[pi]?|4k|uhd){_E}", "2160p", "2160p · 4K · UHD")
_v("q_1440", "quality", rf"{_B}(?:1440p|2k|qhd){_E}", "1440p", "1440p")
_v("q_1080", "quality", rf"{_B}(?:1080[pi]?|fhd|full[ .-]?hd){_E}", "1080p", "1080p · FHD")
_v("q_720", "quality", rf"{_B}(?:720[pi]?|hd[ .-]?ready){_E}", "720p", "720p")
_v("q_576", "quality", rf"{_B}576[pi]?{_E}", "576p", "576p")
_v("q_480", "quality", rf"{_B}480[pi]?{_E}", "480p", "480p")
_v("q_360", "quality", rf"{_B}360[pi]?{_E}", "360p", "360p")
_v("q_hd", "quality", rf"{_B}hd{_E}", "720p", "HD")
_v("q_hdr", "quality", rf"{_B}(?:hdr10\+?|hdr|dolby[ .-]?vision|dv){_E}", "HDR", "HDR10 · Dolby Vision")

# ── Source ───────────────────────────────────────────────────────────────────
_v("src_remux", "source", rf"{_B}(?:bd[ .-]?)?remux{_E}", "REMUX", "REMUX")
_v("src_bluray", "source", rf"{_B}blu[ .-]?ray{_E}", "BluRay", "BluRay")
_v("src_bdrip", "source", rf"{_B}(?:bdrip|brrip|bdr){_E}", "BluRay", "BDRip · BRRip")
_v("src_bd", "source", rf"{_B}bd{_E}", "BluRay", "BD")
_v("src_webdl", "source", rf"{_B}web[ .-]?dl{_E}", "WEB-DL", "WEB-DL")
_v("src_webrip", "source", rf"{_B}web[ .-]?rip{_E}", "WEBRip", "WEBRip")
_v("src_web", "source", rf"{_B}web{_E}", "WEB", "WEB")
_v("src_hdtv", "source", rf"{_B}(?:hdtv|pdtv|dsr|tvrip){_E}", "HDTV", "HDTV")
_v("src_dvdrip", "source", rf"{_B}(?:dvd[ .-]?rip|dvdscr|dvd[ .-]?r?|dvd9){_E}", "DVD", "DVDRip")
_v("src_hdrip", "source", rf"{_B}(?:hd[ .-]?rip|hd[ .-]?light|hdlight){_E}", "HDRip", "HDRip · HDLight")
_v("src_cam", "source", rf"{_B}(?:cam[ .-]?rip|hd[ .-]?cam|cam|tele[ .-]?sync|hdts|telecine){_E}", "CAM", "CAM · TELESYNC")
_v("src_stream_tag", "source", rf"{_B}(?:amzn|nf|dsnp|hmax|atvp|hulu|pcok|max|cr){_E}(?=[ .-]*(?:web|\d{{3,4}}p|multi|vf|vostfr))", "WEB", "AMZN · NF · DSNP")
_v("src_vod_names", "source", rf"{_B}(?:crunchyroll|funimation|wakanim|adn|netflix|disney\+?|prime[ .-]?video){_E}", "WEB", "Crunchyroll · Netflix")

# ── Codec vidéo ──────────────────────────────────────────────────────────────
_v("c_x264", "codec", rf"{_B}(?:x[ .]?264|avc){_E}", "x264", "x264")
_v("c_x265", "codec", rf"{_B}x[ .]?265{_E}", "x265", "x265")
_v("c_hevc", "codec", rf"{_B}hevc{_E}", "x265", "HEVC")
_v("c_h264", "codec", rf"{_B}h[ .]?264{_E}", "x264", "H.264")
_v("c_h265", "codec", rf"{_B}h[ .]?265{_E}", "x265", "H.265")
_v("c_av1", "codec", rf"{_B}av1{_E}", "AV1", "AV1")
_v("c_10bit", "codec", rf"{_B}(?:10[ .-]?bits?|hi10p?|hi10){_E}", "10bit", "10bit · Hi10")
_v("c_8bit", "codec", rf"{_B}8[ .-]?bits?{_E}", "8bit", "8bit")
_v("c_xvid", "codec", rf"{_B}(?:xvid|divx){_E}", "XviD", "XviD · DivX")
_v("c_vp9", "codec", rf"{_B}vp9{_E}", "VP9", "VP9")

# ── Audio ────────────────────────────────────────────────────────────────────
_v("a_aac", "audio", rf"{_B}aac(?:[ .]?\d(?:[ .]\d)?)?{_E}", "AAC", "AAC · AAC2.0")
_v("a_ac3", "audio", rf"{_B}ac[ .-]?3{_E}", "AC3", "AC3")
_v("a_eac3", "audio", rf"{_B}(?:e[ .-]?ac[ .-]?3|ddp?\+?(?:[ .]?\d(?:[ .]\d)?)?|dd\+){_E}", "EAC3", "EAC3 · DDP5.1")
_v("a_dd", "audio", rf"{_B}(?:dd[ .]?\d(?:[ .]\d)?|dolby[ .]?digital){_E}", "AC3", "DD5.1")
_v("a_dtshd", "audio", rf"{_B}dts[ .-]?hd(?:[ .-]?ma)?{_E}", "DTS-HD", "DTS-HD MA")
_v("a_dts", "audio", rf"{_B}dts{_E}", "DTS", "DTS")
_v("a_truehd", "audio", rf"{_B}true[ .-]?hd{_E}", "TrueHD", "TrueHD")
_v("a_atmos", "audio", rf"{_B}atmos{_E}", "Atmos", "Atmos")
_v("a_flac", "audio", rf"{_B}flac{_E}", "FLAC", "FLAC")
_v("a_opus", "audio", rf"{_B}opus{_E}", "Opus", "Opus")
_v("a_mp3", "audio", rf"{_B}mp3{_E}", "MP3", "MP3")
_v("a_51", "audio", r"(?<![A-Za-z0-9.])5\.1(?![0-9])", "5.1", "5.1")
_v("a_71", "audio", r"(?<![A-Za-z0-9.])7\.1(?![0-9])", "7.1", "7.1")
_v("a_20", "audio", r"(?<![A-Za-z0-9.])2\.0(?![0-9])", "2.0", "2.0")

# ── Étiquettes de version ────────────────────────────────────────────────────
_v("t_proper", "tag", rf"{_B}(?:proper|repack|rerip){_E}", None, "PROPER · REPACK")
_v("t_internal", "tag", rf"{_B}(?:internal|int){_E}", None, "iNTERNAL")
_v("t_uncut", "tag", rf"{_B}(?:uncut|unrated|extended|director'?s[ .-]?cut|theatrical|version[ .-]longue){_E}", None, "EXTENDED · UNCUT")
_v("t_remastered", "tag", rf"{_B}(?:remaster(?:ed)?|restored|restaur[ée]e?|remasteris[ée]e?){_E}", None, "REMASTERED")
_v("t_hardsub", "tag", rf"{_B}(?:hard[ .-]?subs?|incrust[ée]s?){_E}", None, "HARDSUB")
_v("t_softsub", "tag", rf"{_B}soft[ .-]?subs?{_E}", None, "SOFTSUB")
_v("t_converted", "tag", rf"{_B}(?:version[ .-]convertie|convertie|converted){_E}", None, "VERSION CONVERTIE")
_v("t_uncensored", "tag", rf"{_B}(?:uncensored|non[ .-]?censur[ée]e?){_E}", None, "UNCENSORED")
_v("t_container", "tag", rf"{_B}(?:mkv|mp4|avi|mov|webm|m4v|wmv|flv|mpe?g){_E}", None, "mkv · mp4")

# ── Parasites propres à Telegram (retirés avant l'analyse) ───────────────────
_v("j_url", "junk", r"(?:https?://|www\.|t\.me/|telegram\.(?:me|dog)/)\S+", None, "https://… · t.me/…")
_v("j_site", "junk", r"(?<![A-Za-z0-9])[a-z0-9-]{3,}\.(?:com|net|org|me|io|tv|cc|xyz|fr|to|ws|vip|pro|info|site|online|club)(?![A-Za-z0-9])", None, "monsite.com")
_v("j_channel_bracket", "junk", r"\[\s*@[^\]]{2,}\]", None, "[@filmserieszonepremium]")
_v("j_channel_at", "junk", r"@\w{3,}", None, "@AnimesZonePremium")
_v("j_hashtag", "junk", r"#[^\W\d_]\w*", None, "#anime")
_v("j_crc", "junk", r"\[[0-9A-Fa-f]{8}\]", None, "[A1B2C3D4]")
_v("j_branding", "junk", r"(?:\bpremium\b\s*:|\bvip\b\s*:|[™®©])", None, "™ · Premium:")
_v("j_by", "junk", rf"{_B}(?:by|par|upload(?:ed)?\s+by|ripped\s+by|sub(?:bed)?\s+by)\s+[@\w.-]+", None, "by NomDuGroupe")
_v("j_fansub_lead", "junk", r"^\s*\[(?P<g>[^\]@]{2,30})\]", None, "[SubsPlease] Titre…")

assert len(VARIABLES) >= 80, "le registre doit contenir au moins 80 variables"

_BY_GROUP: dict[str, list[Var]] = {}
for _var in VARIABLES:
    _BY_GROUP.setdefault(_var.group, []).append(_var)

# Séparateurs de paragraphes décoratifs / emojis -> drapeaux convertis en mots-clés de langue
_FLAGS = {"🇫🇷": " FRENCH ", "🇯🇵": " JPN ", "🇬🇧": " ENG ", "🇺🇸": " ENG ", "🇰🇷": " KOR ", "🇪🇸": " ESP ", "🇮🇹": " ITA ", "🇩🇪": " GER "}
_VIDEO_EXT = re.compile(r"(?:\.(?:mkv|mp4|avi|mov|webm|m4v|wmv|flv|mpe?g|ts|srt|ass))+\s*$", re.I)
_RES_NUMS = {360, 480, 576, 720, 1080, 1440, 2160}

# Familles de langues : « VF » est satisfait par un fichier VF, MULTI, TRUEFRENCH, FRENCH...
_LANG_FAMILY = {
    "VF": {"VF", "MULTI", "DUAL"},
    "VOSTFR": {"VOSTFR", "MULTI"},
    "VO": {"VO", "VOSTFR", "JA", "KO", "EN", "MULTI", "DUAL"},
    "MULTI": {"MULTI", "DUAL"},
}


# ════════════════════════════════════════════════════════════════════════════
#  Résultat
# ════════════════════════════════════════════════════════════════════════════

@dataclass(frozen=True)
class Release:
    title: str | None = None
    year: int | None = None
    season: int | None = None
    season_end: int | None = None        # intégrale de plusieurs saisons : S01-S03
    part: int | None = None
    episode: int | None = None
    episode_end: int | None = None       # S01E01-E03 : fichier qui contient plusieurs épisodes
    total_episodes: int | None = None    # « 04/12 »
    final_season: bool = False
    kind: str | None = None              # movie, ova, special, recap, bonus, saga, arc, pack, trailer, sample, creditless
    kind_number: int | None = None       # « Film 2 », « Saga 1 »
    languages: tuple[str, ...] = ()      # toutes les langues vues : ('MULTI', 'VF'...)
    lang: str | None = None              # langue principale : VOSTFR, VF, MULTI, VO...
    quality: str | None = None           # 2160p, 1080p, 720p, 480p
    source: str | None = None            # BluRay, WEB-DL, HDTV...
    codec: str | None = None
    audio: tuple[str, ...] = ()
    hdr: bool = False
    group: str | None = None             # groupe de release / fansub
    variables: tuple[str, ...] = ()      # noms des variables reconnues (pour le débogage)
    search_text: str = ""                # texte normalisé sans balises techniques (recherche floue)
    confidence: float = 0.0              # 0 à 1

    @property
    def is_episodic(self) -> bool:
        return self.episode is not None or self.season is not None

    @property
    def title_norm(self) -> str:
        return norm(self.title)


def norm(s: str | None) -> str:
    """'Démon  Slayer: Kimetsu!' -> 'demon slayer kimetsu' (sans accents ni ponctuation)."""
    if not s:
        return ""
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r"[\W_]+", " ", s).strip()


# ════════════════════════════════════════════════════════════════════════════
#  Préparation du texte
# ════════════════════════════════════════════════════════════════════════════

def _prepare(text: str) -> tuple[str, str | None]:
    """Nettoie le texte brut. Renvoie (texte propre, groupe de fansub s'il y en avait un)."""
    t = unicodedata.normalize("NFKC", text or "")        # 𝐅𝐢𝐥𝐦𝐒𝐞𝐫𝐢𝐞𝐬 -> FilmSeries, ① -> 1
    t = re.sub(r"[\u200b-\u200f\u2060\ufeff\u00ad]", "", t)
    for flag, word in _FLAGS.items():
        t = t.replace(flag, word)
    # extensions (même doublées : « .mkv.mkv »)
    for _ in range(3):
        stripped = _VIDEO_EXT.sub("", t)
        if stripped == t:
            break
        t = stripped

    group = None
    for var in _BY_GROUP["junk"]:
        if var.name == "j_fansub_lead":
            m = var.rx.search(t)
            if m:
                group = m.group("g").strip()
                t = t[m.end():]
        else:
            t = var.rx.sub(" ", t)

    t = t.replace("_", " ")
    t = re.sub(r"(?<!\d)\.(?=\w)|(?<=\w)\.(?!\d)", " ", t)   # Narcos.S03E01 -> espaces ; 5.1 reste intact
    t = re.sub(r"[^\w\s\-–—·|:.,!?'’()\[\]/&+~#°]", " ", t)  # emojis, flèches, symboles décoratifs
    t = re.sub(r"[\[(]\s*[\])]", " ", t)                     # crochets vides
    return re.sub(r"[ \t]+", " ", t).strip(), group


def _blank(work: str, m: re.Match) -> str:
    return work[: m.start()] + " " * (m.end() - m.start()) + work[m.end():]


def _is_noise_number(n: int) -> bool:
    return 1900 <= n <= 2099 or n in _RES_NUMS


# ════════════════════════════════════════════════════════════════════════════
#  Analyse d'une ligne
# ════════════════════════════════════════════════════════════════════════════

def _parse_line(line: str) -> Release:
    t, group = _prepare(line)
    work = t
    marks: list[int] = []     # début de chaque repère : le titre s'arrête au premier
    seen: list[str] = []

    season = season_end = part = episode = episode_end = total = year = None
    final_season = False
    kind: str | None = None
    kind_n: int | None = None
    kind_start: int | None = None

    def hit(var: Var, m: re.Match, mark: bool = True) -> None:
        nonlocal work
        seen.append(var.name)
        if mark:
            marks.append(m.start())
        work = _blank(work, m)

    def num(m: re.Match, name: str) -> int | None:
        try:
            v = m.group(name)
        except IndexError:
            return None
        return int(v) if v else None

    # 1) saison + épisode ensemble
    for var in _BY_GROUP["sxe"]:
        m = var.rx.search(work)
        if not m:
            continue
        e = num(m, "e")
        if e is not None and var.name in ("sxe_season_then_num", "sxe_season_dash_num") and _is_noise_number(e):
            continue
        season, episode, episode_end, part = num(m, "s"), e, num(m, "e2"), num(m, "p")
        if episode_end is not None and episode_end <= (episode or 0):
            episode_end = None
        hit(var, m)
        break

    # 2) saison seule
    if season is None:
        for var in _BY_GROUP["season"]:
            m = var.rx.search(work)
            if not m:
                continue
            if var.name == "season_final":
                final_season = True
            elif var.name == "season_roman":
                season = _ROMAN.get(m.group("r").lower())
            elif var.name == "season_ordinal_word_fr":
                season = _ORD_FR.get(m.group("w").lower())
            elif var.name == "season_ordinal_word_en":
                season = _ORD_EN.get(m.group("w").lower())
            else:
                season = num(m, "s")
                try:
                    season_end = num(m, "s2")
                except IndexError:
                    season_end = None
            hit(var, m)
            break

    # 3) partie / cour
    if part is None:
        for var in _BY_GROUP["part"]:
            if var.name == "part_p" and episode is None and not re.search(r"\b(?:ep|ép|e)\s?\d", work, re.I):
                continue   # « p 2 » seul n'est accepté que si l'épisode est écrit explicitement
            m = var.rx.search(work)
            if m:
                part = num(m, "p")
                hit(var, m, mark=(var.name != "part_p"))
                break

    # 4) épisode
    if episode is None:
        for var in _BY_GROUP["episode"]:
            m = var.rx.search(work)
            if not m:
                continue
            e = num(m, "e")
            if e is None or _is_noise_number(e) and var.name in ("ep_dash_num", "ep_brackets_num", "ep_leading_num"):
                continue
            if var.name == "ep_slash_total" and (num(m, "t") or 0) < e:
                continue   # « 12/04 » : plutôt une date
            episode, episode_end, total = e, num(m, "e2"), num(m, "t")
            hit(var, m)
            break

    # 5) nature du contenu
    for var in _BY_GROUP["kind"]:
        m = var.rx.search(work)
        if not m:
            continue
        if kind is None:
            kind = var.value
            try:
                kind_n = num(m, "n")
            except IndexError:
                kind_n = None
            kind_start = m.start()
        seen.append(var.name)
        if var.name != "kind_film":      # « One Piece Film Red » : le mot Film reste dans le titre
            marks.append(m.start())
        work = _blank(work, m)
        if var.name in ("kind_saga", "kind_arc") or kind != "movie":
            break

    # 6) année
    for var in _BY_GROUP["year"]:
        m = var.rx.search(work)
        if m:
            year = num(m, "y")
            hit(var, m)
            break

    # 7) langues, qualité, source, codec, audio, étiquettes
    langs: list[str] = []
    for var in _BY_GROUP["lang"]:
        for m in list(var.rx.finditer(work)):
            if m.group(0).strip():
                langs.append(var.value or "")
                hit(var, m)
                work = work  # (blank déjà appliqué)
    quality = None
    for var in _BY_GROUP["quality"]:
        m = var.rx.search(work)
        if not m:
            continue
        if var.name == "q_wxh":
            h = int(m.group("h"))
            val = "2160p" if h >= 2000 else "1440p" if h >= 1400 else "1080p" if h >= 1000 else "720p" if h >= 700 else "480p" if h >= 400 else None
            if val is None:
                continue
            quality = quality or val
        elif var.name == "q_hdr":
            pass
        else:
            quality = quality or var.value
        hit(var, m)
    hdr = "q_hdr" in seen

    source = None
    for var in _BY_GROUP["source"]:
        m = var.rx.search(work)
        if m:
            source = source or var.value
            hit(var, m)
    codec = None
    for var in _BY_GROUP["codec"]:
        m = var.rx.search(work)
        if m:
            codec = codec or var.value
            hit(var, m)
    audio: list[str] = []
    for var in _BY_GROUP["audio"]:
        m = var.rx.search(work)
        if m:
            if var.value and var.value not in audio:
                audio.append(var.value)
            hit(var, m)
    for var in _BY_GROUP["tag"]:
        for m in list(var.rx.finditer(work)):
            hit(var, m)

    # 8) groupe de release : « -R3MiX » collé à la fin, après des balises techniques
    if group is None and (quality or source or codec or audio):
        gm = re.search(r"[-–]\s?([A-Za-z0-9][A-Za-z0-9]{1,14})\s*$", work)
        if gm:
            group = gm.group(1)
            work = work[: gm.start()] + " " * (len(work) - gm.start())
            marks.append(gm.start())

    # 9) dernier recours pour l'épisode : un nombre isolé (hors année et résolution)
    if episode is None and season is not None or (episode is None and kind in (None, "ova", "special", "movie") and kind != "pack"):
        cand = [n for n in re.finditer(r"(?<![\w.])(\d{1,4})(?![\w])", work) if not _is_noise_number(int(n.group(1)))]
        if cand and not (kind == "movie" and season is None):
            n = cand[-1]
            episode = int(n.group(1))
            seen.append("ep_bare_number")
            marks.append(n.start())
            work = _blank(work, n)

    # « Jujutsu Kaisen 0 » : le 0 est le numéro d'un film, pas un épisode
    if episode == 0 and season is None and kind is None:
        kind, kind_n, episode = "movie", 0, None

    # ── titre : ce qui précède le premier repère ──
    cut = min(marks) if marks else len(t)
    head = t[:cut]
    title = _clean_title(head)
    if title is None:
        # Aucun texte avant les repères (« S03E01 Narcos ») : on prend le plus long morceau restant.
        rest = re.sub(r"\s+", " ", work).strip()
        pieces = [p.strip(" -–—·|:,[]()") for p in re.split(r"\s{2,}|[|/]", re.sub(r"[ ]{2,}", "  ", work))]
        pieces = [p for p in pieces if re.search(r"[^\W\d_]{2,}", p)]
        title = _clean_title(max(pieces, key=len)) if pieces else _clean_title(rest)

    primary = _primary_lang(langs)
    found = [x for x in dict.fromkeys(langs) if x]
    search_text = norm(re.sub(r"\s+", " ", work + " " + (title or "")))

    conf = 0.0
    if title:
        conf += 0.4
    if episode is not None or season is not None or kind in ("movie", "pack"):
        conf += 0.3
    if year:
        conf += 0.1
    if primary or quality or source:
        conf += 0.1
    if title and len(norm(title)) >= 3:
        conf += 0.1

    return Release(
        title=title, year=year, season=season, season_end=season_end, part=part, episode=episode,
        episode_end=episode_end, total_episodes=total, final_season=final_season, kind=kind, kind_number=kind_n,
        languages=tuple(found), lang=primary, quality=quality, source=source, codec=codec, audio=tuple(audio),
        hdr=hdr, group=group, variables=tuple(dict.fromkeys(seen)), search_text=search_text,
        confidence=round(min(conf, 1.0), 2),
    )


def _clean_title(s: str) -> str | None:
    lines = [ln.strip(" \t-–—·|:,/~[]()") for ln in (s or "").splitlines()]
    lines = [ln for ln in lines if re.search(r"\w", ln)]
    if not lines:
        return None
    title = re.sub(r"\s+", " ", lines[-1]).strip(" -–—·|:,/~[]()")
    return title if len(title) >= 2 else None


def _primary_lang(langs: list[str]) -> str | None:
    s = set(langs)
    for lang in ("VOSTFR", "VF", "MULTI", "DUAL", "VO", "EN", "JA", "KO", "ES", "IT", "DE", "AR"):
        if lang in s:
            return lang
    return None


# ════════════════════════════════════════════════════════════════════════════
#  API publique
# ════════════════════════════════════════════════════════════════════════════

def _line_score(r: Release) -> float:
    return r.confidence + (0.15 if r.episode is not None else 0) + (0.05 if r.quality else 0)


def parse_release(text: str | None) -> Release:
    """Analyse une légende ou un nom de fichier. Ne lève jamais d'exception.

    Une légende de plusieurs lignes (bandeau de canal + nom de fichier) est analysée ligne par ligne :
    on garde la ligne la plus lisible, et les autres lignes complètent ce qui manque.
    """
    try:
        raw = (text or "").strip()
        if not raw:
            return Release()
        lines = [ln for ln in re.split(r"[\r\n]+", raw) if ln.strip()]
        if len(lines) <= 1:
            return _parse_line(raw)
        parsed = [_parse_line(ln) for ln in lines]
        best = max(parsed, key=_line_score)
        return _fill_gaps(best, [p for p in parsed if p is not best])
    except Exception:  # noqa: BLE001 — jamais bloquer un scan à cause d'une légende bizarre
        return Release()


def _fill_gaps(base: Release, others: list[Release]) -> Release:
    from dataclasses import replace
    out = base
    for o in others:
        out = replace(
            out,
            title=out.title or o.title, year=out.year or o.year,
            lang=out.lang or o.lang, quality=out.quality or o.quality, source=out.source or o.source,
            languages=out.languages or o.languages,
        )
    return out


def parse_pair(caption: str | None, filename: str | None) -> Release:
    """Légende d'abord, puis nom du fichier pour ce qui manque (le plus fiable des deux gagne champ par champ)."""
    from dataclasses import replace
    a, b = parse_release(caption), parse_release(filename)
    if a.confidence < b.confidence:
        a, b = b, a            # a = le plus lisible
    title = a.title
    # une légende de type bandeau (« Premium: ») ne doit pas écraser un vrai titre trouvé dans le nom du fichier
    if not title or (b.title and len(norm(b.title)) > len(norm(title)) and a.episode is None and b.episode is not None):
        title = b.title or title
    return replace(
        a,
        title=title,
        year=a.year or b.year,
        season=a.season if a.season is not None else b.season,
        season_end=a.season_end if a.season_end is not None else b.season_end,
        part=a.part if a.part is not None else b.part,
        episode=a.episode if a.episode is not None else b.episode,
        episode_end=a.episode_end if a.episode_end is not None else b.episode_end,
        total_episodes=a.total_episodes or b.total_episodes,
        kind=a.kind or b.kind, kind_number=a.kind_number if a.kind_number is not None else b.kind_number,
        languages=tuple(dict.fromkeys(a.languages + b.languages)),
        lang=a.lang or b.lang, quality=a.quality or b.quality, source=a.source or b.source,
        codec=a.codec or b.codec, audio=a.audio or b.audio, hdr=a.hdr or b.hdr, group=a.group or b.group,
        variables=tuple(dict.fromkeys(a.variables + b.variables)),
        search_text=(a.search_text + " " + b.search_text).strip(),
        confidence=max(a.confidence, b.confidence),
    )


def lang_matches(wanted: str | None, release: Release) -> bool:
    """Le fichier convient-il à la langue demandée ? (VF accepte VF, MULTI, DUAL...) Sans demande : oui."""
    if not wanted:
        return True
    w = wanted.upper()
    have = set(release.languages) | ({release.lang} if release.lang else set())
    if not have:
        return True          # langue inconnue : on ne l'écarte pas, on la classera plus bas
    return bool(have & _LANG_FAMILY.get(w, {w}))


def quality_rank(q: str | None) -> int:
    return {"2160p": 5, "1440p": 4, "1080p": 3, "720p": 2, "576p": 1, "480p": 1, "360p": 0}.get(q or "", 0)


def variables_by_group() -> dict[str, list[Var]]:
    return {g: list(vs) for g, vs in _BY_GROUP.items()}
