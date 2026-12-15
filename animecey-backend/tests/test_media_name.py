"""Tests du parseur de légendes. Lancer :  python -m unittest tests.test_media_name -v"""
import unittest

from services.media_name import VARIABLES, lang_matches, parse_pair, parse_release


class TestRegistry(unittest.TestCase):
    def test_at_least_80_variables(self):
        self.assertGreaterEqual(len(VARIABLES), 80)

    def test_names_unique(self):
        names = [v.name for v in VARIABLES]
        self.assertEqual(len(names), len(set(names)))


class TestNarcos(unittest.TestCase):
    def test_all_ten_episodes(self):
        for n in range(1, 11):
            r = parse_release(f"[@filmserieszonepremium] Narcos.S03E{n:02d}.MULTi.1080p.BluRay.5.1.x265-R3MiX.mkv.mkv")
            self.assertEqual((r.title, r.season, r.episode), ("Narcos", 3, n))
            self.assertEqual((r.lang, r.quality, r.source, r.codec, r.group), ("MULTI", "1080p", "BluRay", "x265", "R3MiX"))
            self.assertIn("5.1", r.audio)

    def test_banner_line_then_file(self):
        r = parse_release("༆ 𝐅𝐢𝐥𝐦𝐒𝐞𝐫𝐢𝐞𝐬 𝐙𝐨𝐧𝐞 ™ ༆ - 𝐏𝐫𝐞𝐦𝐢𝐮𝐦:\n[@filmserieszonepremium] Narcos.S03E01.MULTi.1080p.mkv")
        self.assertEqual((r.title, r.season, r.episode), ("Narcos", 3, 1))


class TestFormats(unittest.TestCase):
    def check(self, text, title=None, season=None, episode=None, **extra):
        r = parse_release(text)
        self.assertEqual(r.title, title, text)
        self.assertEqual(r.season, season, text)
        self.assertEqual(r.episode, episode, text)
        for k, v in extra.items():
            self.assertEqual(getattr(r, k), v, f"{text} -> {k}")
        return r

    def test_fansub(self):
        self.check("[SubsPlease] Sousou no Frieren - 04 (1080p) [A1B2C3D4].mkv", "Sousou no Frieren", None, 4, group="SubsPlease", quality="1080p")

    def test_fancy_unicode(self):
        self.check("𝐍𝐚𝐫𝐜𝐨𝐬 Saison 3 Épisode 4 VOSTFR 1080p", "Narcos", 3, 4, lang="VOSTFR")

    def test_ordinal_fr(self):
        self.check("Les Carnets de l'Apothicaire 2ème saison ep 07 VF", "Les Carnets de l'Apothicaire", 2, 7, lang="VF")

    def test_nxnn(self):
        self.check("Squid Game 1x03 FRENCH WEB-DL", "Squid Game", 1, 3, lang="VF", source="WEB-DL")

    def test_movie_year(self):
        r = self.check("Oppenheimer (2023) TRUEFRENCH 2160p UHD REMUX HDR", "Oppenheimer", None, None, year=2023, quality="2160p")
        self.assertTrue(r.hdr)

    def test_korean_and_japanese(self):
        self.check("도깨비 Goblin 16화 KOR", "도깨비 Goblin", None, 16, lang="KO")
        self.check("進撃の巨人 第3期 第12話", "進撃の巨人", 3, 12)

    def test_channel_handle_and_bare_number(self):
        self.check("@AnimesZonePremium Kage no Jitsuryokusha ni Naritakute! Saison 02 10 VOSTFR",
                   "Kage no Jitsuryokusha ni Naritakute!", 2, 10, lang="VOSTFR")
        self.check("Black Clover 01 Multi", "Black Clover", None, 1, lang="MULTI")

    def test_movies(self):
        r = self.check("One Piece Film Red VOSTFR 1080p", "One Piece Film Red", None, None, kind="movie")
        r = self.check("Jujutsu.Kaisen.0.2021.MULTi.1080p.BluRay.x264.mkv", "Jujutsu Kaisen", None, None, kind="movie", kind_number=0, year=2021)

    def test_multi_episode_file(self):
        self.check("Breaking Bad S01E01-E03 FRENCH", "Breaking Bad", 1, 1, episode_end=3)

    def test_part(self):
        self.check("Demon Slayer S02 Partie 2 Ep 05 VOSTFR", "Demon Slayer", 2, 5, part=2)

    def test_season_pack(self):
        self.check("Friends Intégrale Saisons 1 à 10 FRENCH", "Friends", 1, None, season_end=10, kind="pack")

    def test_title_with_number_kept(self):
        self.check("Mob Psycho 100 - 03 VOSTFR", "Mob Psycho 100", None, 3)

    def test_number_leading(self):
        self.check("05 - Attack on Titan VOSTFR", "Attack on Titan", None, 5)

    def test_title_after_markers(self):
        self.check("S03E01 Narcos", "Narcos", 3, 1)

    def test_slot_kinds(self):
        self.check("Naruto / Arc 3 (Pays des Vagues) — Épisode 5 [VF]", "Naruto", None, 5, kind="arc", kind_number=3)
        self.check("Fullmetal Alchemist Brotherhood OAV 2 VOSTFR", "Fullmetal Alchemist Brotherhood", None, None, kind="ova", kind_number=2)

    def test_long_running(self):
        self.check("One Piece S21E1090 MULTI 1080p WEB", "One Piece", 21, 1090)


class TestRobustness(unittest.TestCase):
    def test_never_raises(self):
        for s in (None, "", "   ", "\n\n", "@@@", "🔥🔥🔥", "....mkv", "x" * 5000, "S99E9999"):
            parse_release(s)

    def test_unreadable_has_low_confidence(self):
        self.assertLess(parse_release("xqzzy_v2 final.mkv").confidence, 0.7)
        self.assertEqual(parse_release("").confidence, 0.0)


class TestPairAndLang(unittest.TestCase):
    def test_caption_plus_filename(self):
        r = parse_pair("Narcos VF", "Narcos.S03E04.1080p.mkv")
        self.assertEqual((r.title, r.season, r.episode, r.lang, r.quality), ("Narcos", 3, 4, "VF", "1080p"))

    def test_banner_caption_does_not_override_filename(self):
        r = parse_pair("༆ FilmSeries Zone ™ ༆ - Premium:", "Narcos.S03E04.MULTi.1080p.mkv")
        self.assertEqual((r.title, r.season, r.episode), ("Narcos", 3, 4))

    def test_lang_families(self):
        self.assertTrue(lang_matches("VF", parse_release("Narcos S03E01 MULTi")))
        self.assertTrue(lang_matches("VF", parse_release("Narcos S03E01 TRUEFRENCH")))
        self.assertFalse(lang_matches("VF", parse_release("Narcos S03E01 VOSTFR")))
        self.assertTrue(lang_matches("VOSTFR", parse_release("Narcos S03E01")))   # langue inconnue : pas écarté


if __name__ == "__main__":
    unittest.main()
