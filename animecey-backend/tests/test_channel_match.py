"""Tests du filtre intelligent.  python -m unittest tests.test_channel_match -v"""
import unittest

from services.channel_match import Candidate, build_query, rank, score_candidate
from services.media_name import norm, parse_pair


def cand(i, name, caption=""):
    r = parse_pair(caption, name)
    return Candidate(
        id=i, title_norm=r.title_norm, search_text=norm(f"{caption} {name}"), season=r.season, episode=r.episode,
        episode_end=r.episode_end, year=r.year, kind=r.kind, language=r.lang, languages=",".join(r.languages),
        quality=r.quality, message_id=i,
    )


NARCOS = [cand(i, f"[@filmserieszonepremium] Narcos.S03E{i:02d}.MULTi.1080p.BluRay.5.1.x265-R3MiX.mkv.mkv") for i in range(1, 11)]
OTHERS = [
    cand(20, "Narcos.Mexico.S01E01.FRENCH.720p.WEB.mkv"),
    cand(21, "Attack.on.Titan.S04E01.VOSTFR.1080p.mkv"),
    cand(22, "Oppenheimer.2023.TRUEFRENCH.1080p.BluRay.mkv"),
    cand(23, "Oppenheimer.1980.FRENCH.DVDRip.mkv"),
    cand(24, "xk93-7712.mkv", "Demon Slayer Kimetsu no Yaiba Saison 2 Ep 05 VOSTFR"),     # titre dans la légende
    cand(25, "VID_20240101_123456.mp4", "𝐒𝐩𝐲 𝐱 𝐅𝐚𝐦𝐢𝐥𝐲 𝟎𝟑 𝐕𝐅"),                                   # nom illisible, légende en gras unicode
]
ALL = NARCOS + OTHERS


class TestRank(unittest.TestCase):
    def test_exact_episode(self):
        r = rank(build_query("Narcos S03E04"), ALL)
        self.assertTrue(r.exact)
        self.assertEqual(r.hits[0][0].id, 4)

    def test_french_wording_and_lang(self):
        r = rank(build_query("narcos saison 3 episode 7 vf"), ALL)
        self.assertEqual(r.hits[0][0].id, 7)
        self.assertTrue(r.hits[0][1].lang_ok)             # MULTI satisfait VF

    def test_typo(self):
        r = rank(build_query("narcoss s3e2"), ALL)
        self.assertEqual(r.hits[0][0].id, 2)

    def test_spaced_and_glued(self):
        r = rank(build_query("demonslayer kimetsu s2e5"), ALL)
        self.assertEqual(r.hits[0][0].id, 24)

    def test_title_only_in_caption(self):
        r = rank(build_query("Demon Slayer saison 2 episode 5"), ALL)
        self.assertEqual(r.hits[0][0].id, 24)

    def test_unreadable_filename(self):
        r = rank(build_query("Spy x Family episode 3"), ALL)
        self.assertTrue(r.hits and r.hits[0][0].id == 25)

    def test_missing_episode_gives_available(self):
        r = rank(build_query("Narcos S03E11"), ALL)
        self.assertFalse(r.exact)
        self.assertEqual([e for s, e in r.available if s == 3], list(range(1, 11)))

    def test_missing_title_gives_nothing(self):
        r = rank(build_query("Breaking Bad S01E01"), ALL)
        self.assertEqual(r.hits, [])

    def test_movie_year_prefers_right_year(self):
        r = rank(build_query("Oppenheimer 2023"), ALL)
        self.assertEqual(r.hits[0][0].id, 22)

    def test_movie_not_confused_with_episodes(self):
        r = rank(build_query("Oppenheimer"), ALL)
        self.assertIn(r.hits[0][0].id, (22, 23))

    def test_language_mismatch_is_kept_but_flagged(self):
        r = rank(build_query("Attack on Titan S04E01 VF"), ALL)
        self.assertEqual(r.hits[0][0].id, 21)
        self.assertFalse(r.hits[0][1].lang_ok)

    def test_suggestions_when_close(self):
        r = rank(build_query("Narcos Mexico"), NARCOS)
        self.assertEqual(r.hits, [])                       # « Narcos » n'est pas « Narcos Mexico »...
        self.assertIn("narcos", r.suggestions)             # ...mais on le propose

    def test_season_pack_accepted_for_episode(self):
        pack = cand(30, "Friends.Integrale.S01-S10.FRENCH.1080p.mkv")
        sc = score_candidate(build_query("Friends S02E05"), pack)
        self.assertIsNotNone(sc)
        self.assertEqual(sc.note, "saison complète")

    def test_multi_episode_file_covers_each_episode(self):
        f = cand(31, "Breaking.Bad.S01E01-E03.FRENCH.mkv")
        self.assertIsNotNone(score_candidate(build_query("Breaking Bad S01E02"), f))
        self.assertEqual(score_candidate(build_query("Breaking Bad S01E05"), f).score, 0.0)

    def test_wrong_season_dropped(self):
        sc = score_candidate(build_query("Narcos S02E01"), NARCOS[0])
        self.assertEqual((sc.score, sc.note), (0.0, "season_mismatch"))


if __name__ == "__main__":
    unittest.main()
