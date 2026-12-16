import api from "./axios";

export interface RequestableTitle {
  tmdb_id: number;
  media_type: "movie" | "tv";
  title: string;
  year: number | null;
  poster_url: string | null;
  overview: string;
  genres: string[];
  /** Nombre de personnes qui l'ont déjà demandé. */
  requests: number;
}

export type RequestChannel = "email" | "telegram" | "whatsapp";

export async function searchRequestable(q: string): Promise<RequestableTitle[]> {
  const { data } = await api.get<{ items: RequestableTitle[] }>("/requests/search", { params: { q } });
  return data.items;
}

export async function makeRequest(body: {
  tmdb_id: number;
  media_type: "movie" | "tv";
  channel: RequestChannel;
  contact?: string;
}): Promise<{ id: number; title: string }> {
  const { data } = await api.post("/requests", body);
  return data;
}
