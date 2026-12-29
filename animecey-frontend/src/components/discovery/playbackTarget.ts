import type { Episode } from "@/types";
/** Watch routes take episode IDs; catalogue IDs must first resolve to an episode. */
export function playbackTarget(animeId: number, episodes: Episode[]): string {
  const first = episodes
    .filter((e) => e.anime_id === animeId)
    .sort((a, b) => a.season_number - b.season_number || a.episode_number - b.episode_number)[0];
  return first ? `/watch/${first.id}` : `/anime/${animeId}`;
}
