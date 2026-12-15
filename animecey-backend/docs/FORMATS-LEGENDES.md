# Formats de légendes et de noms de fichiers reconnus

Le parseur (`services/media_name.py`) reconnaît **148 variables**. Fichier généré : pour en ajouter une, ajoute une ligne `_v(...)` dans le module puis relance `python outils/4-doc-formats.py`.

## Saison + épisode ensemble (14)

| Variable | Exemple reconnu | Valeur |
|---|---|---|
| `sxe_multi_e` | S01E01E02 · S01E01-E03 |  |
| `sxe_multi_dash` | S01E01-03 |  |
| `sxe_part` | S02P1E03 · S02 Partie 2 Ep 03 |  |
| `sxe_std` | S03E01 · S3E1 · S03 E01 |  |
| `sxe_x` | 3x04 |  |
| `sxe_dotted` | S03.04 |  |
| `sxe_jp` | 第3期 第12話 |  |
| `sxe_word_fr` | Saison 3 Épisode 4 |  |
| `sxe_word_en` | Season 3 Episode 4 |  |
| `sxe_word_short` | Saison 3 Ép.4 |  |
| `sxe_ordinal_fr` | 2ème saison ep 07 |  |
| `sxe_ordinal_en` | 2nd season episode 7 |  |
| `sxe_season_dash_num` | Saison 3 - 04 |  |
| `sxe_season_then_num` | Saison 02 10 VOSTFR |  |

## Saison seule (11)

| Variable | Exemple reconnu | Valeur |
|---|---|---|
| `season_range_s` | S01-S03 |  |
| `season_range_word` | Saisons 1 à 3 |  |
| `season_jp` | 第3期 |  |
| `season_ordinal_word_fr` | deuxième saison |  |
| `season_ordinal_word_en` | second season |  |
| `season_ordinal_fr_num` | 3ème saison |  |
| `season_ordinal_en_num` | 3rd season |  |
| `season_roman` | Season III |  |
| `season_final` | Final Season |  |
| `season_word` | Saison 3 · Season 03 |  |
| `season_s` | S03 |  |

## Partie / cour (2)

| Variable | Exemple reconnu | Valeur |
|---|---|---|
| `part_word` | Partie 2 · Cour 2 · Pt2 |  |
| `part_p` | S02 Ep01 P2 (seulement après un épisode) |  |

## Épisode seul (18)

| Variable | Exemple reconnu | Valeur |
|---|---|---|
| `ep_range_word` | Episodes 01-12 · Ep 1 à 5 |  |
| `ep_word_full` | Épisode 04 · Episode n°4 |  |
| `ep_abbr` | Ep04 · Ép. 4 · EP.04 |  |
| `ep_nth_fr` | 4ème épisode |  |
| `ep_nth_en` | 4th episode |  |
| `ep_numero` | n°4 |  |
| `ep_slash_total` | 04/12 |  |
| `ep_word_total` | 04 sur 12 · 04 of 12 |  |
| `ep_jp` | 第12話 · 12話 |  |
| `ep_cn` | 第12集 |  |
| `ep_kr` | 16화 · 16회 |  |
| `ep_ru` | серия 4 |  |
| `ep_E` | E04 · E04v2 |  |
| `ep_hash` | #04 |  |
| `ep_version` | 04v2 |  |
| `ep_dash_num` | Titre - 04 (fansub) |  |
| `ep_brackets_num` | Titre [04] · Titre (04) |  |
| `ep_leading_num` | 05 - Titre |  |

## Nature du contenu (11)

| Variable | Exemple reconnu | Valeur |
|---|---|---|
| `kind_film` | Film · Movie 2 | movie |
| `kind_ova` | OAV · OVA 2 | ova |
| `kind_special` | Spécial · Hors-série | special |
| `kind_recap` | Récap | recap |
| `kind_bonus` | Bonus · Making of | bonus |
| `kind_saga` | Saga 1 (East Blue) | saga |
| `kind_arc` | Arc 3 (Pays des Vagues) | arc |
| `kind_pack` | Intégrale · Complete · Batch | pack |
| `kind_trailer` | Bande-annonce · Trailer · PV | trailer |
| `kind_sample` | Sample | sample |
| `kind_creditless` | NCOP · NCED | creditless |

## Année (4)

| Variable | Exemple reconnu | Valeur |
|---|---|---|
| `year_range` | 2019-2021 |  |
| `year_paren` | (2023) |  |
| `year_bracket` | [2023] |  |
| `year_plain` | Oppenheimer 2023 TRUEFRENCH |  |

## Langue (23)

| Variable | Exemple reconnu | Valeur |
|---|---|---|
| `lang_vostfr` | VOSTFR | VOSTFR |
| `lang_vost` | VOST | VOSTFR |
| `lang_vosta` | VOSTA | VOSTFR |
| `lang_subfrench` | SUBFRENCH · STFR | VOSTFR |
| `lang_sous_titres` | Sous-titré français | VOSTFR |
| `lang_vff` | VFF | VF |
| `lang_vfq` | VFQ | VF |
| `lang_vfi` | VFI | VF |
| `lang_vf2` | VF2 | VF |
| `lang_vof` | VOF | VF |
| `lang_truefrench` | TRUEFRENCH | VF |
| `lang_french` | FRENCH · Français | VF |
| `lang_vf` | VF | VF |
| `lang_multi` | MULTi · MULTI-VF2 | MULTI |
| `lang_dual` | DUAL AUDIO | DUAL |
| `lang_vo` | VO | VO |
| `lang_eng` | ENG · ENGLISH | EN |
| `lang_jap` | JAP · JPN | JA |
| `lang_kor` | KOR · Korean | KO |
| `lang_esp` | ESP · LATINO | ES |
| `lang_ita` | ITA | IT |
| `lang_ger` | GER · GERMAN | DE |
| `lang_ara` | ARABIC | AR |

## Qualité (10)

| Variable | Exemple reconnu | Valeur |
|---|---|---|
| `q_wxh` | 1920x1080 |  |
| `q_2160` | 2160p · 4K · UHD | 2160p |
| `q_1440` | 1440p | 1440p |
| `q_1080` | 1080p · FHD | 1080p |
| `q_720` | 720p | 720p |
| `q_576` | 576p | 576p |
| `q_480` | 480p | 480p |
| `q_360` | 360p | 360p |
| `q_hd` | HD | 720p |
| `q_hdr` | HDR10 · Dolby Vision | HDR |

## Source (13)

| Variable | Exemple reconnu | Valeur |
|---|---|---|
| `src_remux` | REMUX | REMUX |
| `src_bluray` | BluRay | BluRay |
| `src_bdrip` | BDRip · BRRip | BluRay |
| `src_bd` | BD | BluRay |
| `src_webdl` | WEB-DL | WEB-DL |
| `src_webrip` | WEBRip | WEBRip |
| `src_web` | WEB | WEB |
| `src_hdtv` | HDTV | HDTV |
| `src_dvdrip` | DVDRip | DVD |
| `src_hdrip` | HDRip · HDLight | HDRip |
| `src_cam` | CAM · TELESYNC | CAM |
| `src_stream_tag` | AMZN · NF · DSNP | WEB |
| `src_vod_names` | Crunchyroll · Netflix | WEB |

## Codec vidéo (10)

| Variable | Exemple reconnu | Valeur |
|---|---|---|
| `c_x264` | x264 | x264 |
| `c_x265` | x265 | x265 |
| `c_hevc` | HEVC | x265 |
| `c_h264` | H.264 | x264 |
| `c_h265` | H.265 | x265 |
| `c_av1` | AV1 | AV1 |
| `c_10bit` | 10bit · Hi10 | 10bit |
| `c_8bit` | 8bit | 8bit |
| `c_xvid` | XviD · DivX | XviD |
| `c_vp9` | VP9 | VP9 |

## Audio (14)

| Variable | Exemple reconnu | Valeur |
|---|---|---|
| `a_aac` | AAC · AAC2.0 | AAC |
| `a_ac3` | AC3 | AC3 |
| `a_eac3` | EAC3 · DDP5.1 | EAC3 |
| `a_dd` | DD5.1 | AC3 |
| `a_dtshd` | DTS-HD MA | DTS-HD |
| `a_dts` | DTS | DTS |
| `a_truehd` | TrueHD | TrueHD |
| `a_atmos` | Atmos | Atmos |
| `a_flac` | FLAC | FLAC |
| `a_opus` | Opus | Opus |
| `a_mp3` | MP3 | MP3 |
| `a_51` | 5.1 | 5.1 |
| `a_71` | 7.1 | 7.1 |
| `a_20` | 2.0 | 2.0 |

## Étiquettes de version (9)

| Variable | Exemple reconnu | Valeur |
|---|---|---|
| `t_proper` | PROPER · REPACK |  |
| `t_internal` | iNTERNAL |  |
| `t_uncut` | EXTENDED · UNCUT |  |
| `t_remastered` | REMASTERED |  |
| `t_hardsub` | HARDSUB |  |
| `t_softsub` | SOFTSUB |  |
| `t_converted` | VERSION CONVERTIE |  |
| `t_uncensored` | UNCENSORED |  |
| `t_container` | mkv · mp4 |  |

## Parasites Telegram retirés avant l'analyse (9)

| Variable | Exemple reconnu | Valeur |
|---|---|---|
| `j_url` | https://… · t.me/… |  |
| `j_site` | monsite.com |  |
| `j_channel_bracket` | [@filmserieszonepremium] |  |
| `j_channel_at` | @AnimesZonePremium |  |
| `j_hashtag` | #anime |  |
| `j_crc` | [A1B2C3D4] |  |
| `j_branding` | ™ · Premium: |  |
| `j_by` | by NomDuGroupe |  |
| `j_fansub_lead` | [SubsPlease] Titre… |  |
