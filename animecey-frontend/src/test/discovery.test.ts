import { describe, expect, it } from "vitest";
import { matchingTitles, chooseTitle } from "@/components/discovery/randomTitle";
import type { Anime } from "@/types";
const titles = [
  { id: 1, category: "anime", type: "serie" },
  { id: 2, category: "live", type: "film" },
  { id: 3, category: "live", type: "serie" },
  { id: 4, category: "anime", type: "film" },
] as Anime[];
describe("Surprends-moi", () => {
  it("animé includes Japanese animated movies and series", () =>
    expect(matchingTitles(titles, "anime").map((t) => t.id)).toEqual([1, 4]));
  it("film selects live-action films only", () =>
    expect(matchingTitles(titles, "film").map((t) => t.id)).toEqual([2]));
  it("série selects live-action series only", () =>
    expect(matchingTitles(titles, "serie").map((t) => t.id)).toEqual([3]));
  it("Non, un autre avoids repeating the previous title when alternatives exist", () =>
    expect(chooseTitle(titles, 1, () => 0)?.id).toBe(2));
  it("single title can be selected again", () =>
    expect(chooseTitle([titles[0]!], 1, () => 0)?.id).toBe(1));
  it("empty catalog has no invented title", () =>
    expect(chooseTitle([], undefined, () => 0)).toBeUndefined());
});

import { playbackTarget } from "@/components/discovery/playbackTarget";
import type { Episode } from "@/types";
describe("Regarder maintenant", () => {
  it("opens the episode ID, never the catalogue ID", () =>
    expect(
      playbackTarget(12, [
        { id: 444, anime_id: 12, season_number: 1, episode_number: 1 } as Episode,
      ]),
    ).toBe("/watch/444"));
  it("opens the detail page when no episode is available", () =>
    expect(playbackTarget(12, [])).toBe("/anime/12"));
  it("ignores episodes from another title", () =>
    expect(
      playbackTarget(12, [
        { id: 444, anime_id: 99, season_number: 1, episode_number: 1 } as Episode,
      ]),
    ).toBe("/anime/12"));
});
