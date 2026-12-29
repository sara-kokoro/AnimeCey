/**
 * Le blog est gardé sur le téléphone. L'app demande seulement « ma version est-elle à jour ? » ;
 * les articles ne sont renvoyés qu'après « Actualiser le blog » dans l'admin.
 */
import { useQuery } from "@tanstack/react-query";
import api from "@/api/axios";
import type { BlogPostFull } from "@/api/blog";

export type PackPost = BlogPostFull & { likes_count?: number };
interface Pack { version: string; items: PackPost[] }
const KEY = "magi:blogpack";

export function localPack(): Pack | undefined {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? "null") as Pack | null;
    return p?.items ? p : undefined;
  } catch {
    return undefined;
  }
}

async function fetchPack(): Promise<Pack> {
  const mine = localPack();
  // un blog encore vide est toujours redemandé
  const { data } = await api.get<Pack & { changed: boolean }>("/blog/pack", { params: { since: mine?.items.length ? mine.version : "" } });
  if (!data.changed && mine) return mine;
  const pack = { version: data.version, items: data.items };
  try {
    localStorage.setItem(KEY, JSON.stringify(pack));
  } catch {
    /* trop lourd : gardé en mémoire seulement */
  }
  return pack;
}

export function useBlogPack() {
  return useQuery({ queryKey: ["blog-pack"], queryFn: fetchPack, initialData: localPack, initialDataUpdatedAt: 0, staleTime: 10 * 60_000, retry: 1 });
}

export async function blogLikeState(slug: string): Promise<{ liked: boolean; likes_count: number }> {
  return (await api.get(`/blog/${encodeURIComponent(slug)}/like`)).data;
}
export async function setBlogLike(slug: string, on: boolean): Promise<{ liked: boolean; likes_count: number }> {
  const url = `/blog/${encodeURIComponent(slug)}/like`;
  return (await (on ? api.post(url) : api.delete(url))).data;
}
