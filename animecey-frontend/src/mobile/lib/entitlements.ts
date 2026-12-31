/**
 * Ce que chaque plan débloque dans l'application Android. Source unique : les écrans, les pubs,
 * les profils et les téléchargements lisent ce fichier. Le serveur applique les mêmes règles de son côté.
 */
import { useMemo } from "react";
import { useAuthStore, type AuthUser } from "@/stores/auth";
import { isNativeApp } from "@/lib/nativeDownloads";

export type PlanId = "free" | "pro" | "mage";

export interface Limits {
  /** appareils qui regardent en même temps (le plus ancien est déconnecté au-delà) */
  sessions: number;
  /** profils dans « Qui regarde ? » */
  profiles: number;
  /** demandes de titres par jour, null = illimité */
  requestsPerDay: number | null;
  /** pubs Monetag et pubs vidéo avant téléchargement */
  networkAds: boolean;
  /** pubs des annonceurs (emplacements maison) */
  houseAds: boolean;
  /** 0 = standard, 1 = plus rapide, 2 = extrêmement rapide */
  downloadSpeed: 0 | 1 | 2;
  galleryExport: boolean;
  themes: boolean;
  appIcons: boolean;
  /** un épisode téléchargé reprend où on l'a laissé, 5 secondes avant */
  resumeDownloads: boolean;
}

export const LIMITS: Record<PlanId, Limits> = {
  free: { sessions: 1, profiles: 1, requestsPerDay: 5, networkAds: true, houseAds: true, downloadSpeed: 0, galleryExport: false, themes: false, appIcons: false, resumeDownloads: false },
  pro: { sessions: 2, profiles: 2, requestsPerDay: 15, networkAds: false, houseAds: false, downloadSpeed: 1, galleryExport: false, themes: false, appIcons: true, resumeDownloads: true },
  mage: { sessions: 6, profiles: 6, requestsPerDay: null, networkAds: false, houseAds: false, downloadSpeed: 2, galleryExport: true, themes: true, appIcons: true, resumeDownloads: true },
};

export const PLAN_NAME: Record<PlanId, string> = { free: "Gratuit", pro: "Pro", mage: "Mage" };

export interface Entitlements {
  plan: PlanId;
  /** fin du plan payant (ISO), null pour le plan gratuit */
  until: string | null;
  paid: boolean;
  limits: Limits;
  /** vrai dans l'app quand le plan retire les pubs Monetag et les pubs vidéo */
  hideNetworkAds: boolean;
  /** vrai dans l'app quand le plan retire aussi les pubs des annonceurs */
  hideHouseAds: boolean;
}

/** Le plan du compte. Un plan dont la date est passée redevient gratuit, sans attendre le serveur. */
export function planOf(user: Pick<AuthUser, "plan" | "plan_expires_at"> | null | undefined): { id: PlanId; until: string | null } {
  const id = user?.plan === "pro" || user?.plan === "mage" ? user.plan : "free";
  if (id === "free") return { id, until: null };
  const until = user?.plan_expires_at ?? null;
  if (until && new Date(until).getTime() <= Date.now()) return { id: "free", until: null };
  return { id, until };
}

function build(user: AuthUser | null): Entitlements {
  const { id, until } = planOf(user);
  const limits = LIMITS[id];
  const native = isNativeApp();
  return { plan: id, until, paid: id !== "free", limits, hideNetworkAds: native && !limits.networkAds, hideHouseAds: native && !limits.houseAds };
}

export function useEntitlements(): Entitlements {
  const user = useAuthStore((s) => s.user);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => build(user), [user]);
}

/** Pour le code qui n'est pas un composant (stores). */
export function getEntitlements(): Entitlements {
  return build(useAuthStore.getState().user);
}

/** « 12 mars 2027 » */
export function untilLabel(until: string | null): string {
  if (!until) return "";
  try {
    return new Date(until).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  } catch {
    return "";
  }
}
