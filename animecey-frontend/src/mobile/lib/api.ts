import api from "@/api/axios";
import type { Anime, Episode } from "@/types";

export interface Provider { name: string; kind: string; logo_url: string | null }
export interface WhereToWatch { country: string | null; link: string | null; providers: Provider[] }
export async function fetchWhere(id: number): Promise<WhereToWatch> {
  const country = /-([A-Z]{2})\b/.exec(navigator.language)?.[1] ?? "FR";
  return (await api.get(`/animes/${id}/where-to-watch`, { params: { country } })).data;
}

export interface Release {
  id: number; media: "film" | "serie"; kind: string; title: string; season: number; episode: number;
  episode_title: string | null; overview: string | null; poster_url: string | null; release_date: string; anime_id: number | null;
}
export async function fetchReleases(week: number): Promise<{ week_start: string; entries: Release[] }> {
  return (await api.get("/calendar/releases", { params: { week } })).data;
}

export interface Resume { id: number; episode: Episode; anime: Anime; progress_seconds: number }

export const art = (a: Pick<Anime, "banner_url" | "poster_url">) => (a.banner_url || a.poster_url || "").replace(/^http:/, "https:");
export const kindOf = (a: Anime) => (a.category === "live" ? (a.type === "film" ? "Film" : "Série") : a.type === "film" ? "Film d'animation" : "Animé");

/** Ouvre un lien hors de l'app. */
export function openOutside(url: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const n = (window as any).MagiNative;
  if (n?.openExternal) n.openExternal(url);
  else window.open(url, "_blank", "noopener");
}

export async function share(title: string, url: string): Promise<"shared" | "copied" | "no"> {
  try {
    if (navigator.share) {
      await navigator.share({ title, url });
      return "shared";
    }
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "no";
  }
}
export const SITE = "https://www.magi-stream.online";
