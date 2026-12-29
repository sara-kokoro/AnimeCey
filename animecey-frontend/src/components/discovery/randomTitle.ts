import type { Anime } from "@/types";
export type DiscoveryKind = "anime" | "film" | "serie";
export function matchingTitles(titles: Anime[], kind: DiscoveryKind): Anime[] {
  return titles.filter((title) =>
    kind === "anime"
      ? title.category === "anime"
      : title.category === "live" && title.type === kind,
  );
}
export function chooseTitle(
  titles: Anime[],
  previousId?: number,
  random: () => number = Math.random,
): Anime | undefined {
  const alternatives = titles.filter((t) => t.id !== previousId);
  const pool = alternatives.length ? alternatives : titles;
  if (!pool.length) return undefined;
  return pool[Math.min(pool.length - 1, Math.max(0, Math.floor(random() * pool.length)))];
}
