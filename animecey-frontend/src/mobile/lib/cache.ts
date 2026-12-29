/** Affiche tout de suite ce qu'on avait à la dernière ouverture, puis met à jour en arrière-plan. */
import { dehydrate, hydrate, type QueryClient } from "@tanstack/react-query";

const KEY = "magi:qcache:1";
const KEEP = new Set(["featured", "top-week", "top-rated", "latest", "trending", "live-home", "calendar", "releases", "watchlist-app", "continue-watching"]);
const MAX_AGE = 7 * 86_400_000;

export function restoreCache(qc: QueryClient) {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as { at: number; state: unknown } | null;
    if (raw && Date.now() - raw.at < MAX_AGE) hydrate(qc, raw.state);
  } catch {
    localStorage.removeItem(KEY);
  }
}
export function persistCache(qc: QueryClient) {
  let t: ReturnType<typeof setTimeout> | undefined;
  qc.getQueryCache().subscribe(() => {
    clearTimeout(t);
    t = setTimeout(() => {
      try {
        const state = dehydrate(qc, { shouldDehydrateQuery: (q) => q.state.status === "success" && KEEP.has(String(q.queryKey[0])) });
        localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), state }));
      } catch {
        /* stockage plein : l'app marche sans */
      }
    }, 1500);
  });
}
export function clearPrivateCache(qc: QueryClient) {
  qc.clear();
  localStorage.removeItem(KEY);
}
