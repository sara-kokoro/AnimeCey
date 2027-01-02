export type Language = "VF" | "VOSTFR";

export interface Anime {
  id: number;
  title: string;
  title_jp?: string;
  type: "serie" | "film";
  status: "ongoing" | "completed" | "upcoming";
  synopsis: string;
  poster_url: string;
  banner_url?: string;
  logo_url?: string | null;
  genres: string[];
  score: number;
  year: number;
  trailer_url?: string;
  category?: "anime" | "live";
  /** droits de diffusion déclarés : lecture et téléchargement possibles */
  playable?: boolean;
  languages_available: Language[];
  seasons_count: number;
  episodes_count: number;
}

export interface CatalogFilters {
  query?: string;
  genres?: string[];
  type?: "all" | "serie" | "film";
  category?: "all" | "anime" | "live";
  language?: "all" | "VF" | "VOSTFR" | "BOTH";
  status?: "all" | "ongoing" | "completed" | "upcoming";
  year?: number | "all";
  sort?: "az" | "za" | "score" | "recent";
}

export interface Episode {
  id: number;
  anime_id: number;
  episode_number: number;
  title?: string;
  thumbnail_url?: string;
  duration?: number;
  language: Language;
  season_number: number;
  servcey1_available: boolean;
  servcey2_available: boolean;
  likes_count: number;
  comments_count: number;
  air_date?: string;
}