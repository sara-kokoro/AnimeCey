/** Les plans payants de l'app : prix, durées et textes de la page des plans. Les droits eux-mêmes : src/lib/entitlements.ts */
import { LIMITS } from "@/lib/entitlements";
import type { PerkId } from "../art/PerkIcon";
import { artUrl } from "../art/img";

export type PaidPlan = "pro" | "mage";

/** Remise sur les durées longues (3 mois et 1 an). */
export const DISCOUNT = 0.17;
export const MONTHLY: Record<PaidPlan, number> = { pro: 600, mage: 1200 };
export const PERIODS = [
  { months: 1, label: "Mensuel" },
  { months: 3, label: "3 mois" },
  { months: 12, label: "1 an" },
] as const;

/** Prix total pour la durée, arrondi à 10 F. */
export function priceFor(plan: PaidPlan, months: number): number {
  const base = MONTHLY[plan] * months;
  return months <= 1 ? base : Math.round((base * (1 - DISCOUNT)) / 10) * 10;
}

export const perMonth = (plan: PaidPlan, months: number) => Math.round(priceFor(plan, months) / months / 10) * 10;
export const money = (n: number) => `${n.toLocaleString("fr-FR").replace(/\s/g, "\u00a0")}\u00a0F`;

/** Prix hors zone franc, identiques en euros et en dollars : 1 pour Pro, 2 pour Mage par mois. */
export const MONTHLY_WORLD: Record<PaidPlan, number> = { pro: 1, mage: 2 };
export type Currency = "XOF" | "EUR" | "USD";
export function worldPrice(plan: PaidPlan, months: number): number {
  const base = MONTHLY_WORLD[plan] * months;
  return months <= 1 ? base : Math.round(base * (1 - DISCOUNT) * 100) / 100;
}
export function priceLabel(plan: PaidPlan, months: number, currency: Currency): string {
  if (currency === "XOF") return money(priceFor(plan, months));
  const n = worldPrice(plan, months);
  return `${n.toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2 })} ${currency === "EUR" ? "€" : "$"}`;
}
export const isPaidPlan = (v: unknown): v is PaidPlan => v === "pro" || v === "mage";

export interface Perk { icon: PerkId; title: string; text: string }
export interface PlanCard {
  id: PaidPlan;
  name: string;
  tagline: string;
  badge?: string;
  features: Perk[];
  note?: string;
}

/** Les icônes d'app ne sont promises que si leurs images sont bien dans l'APK. */
const hasIcons = ["maki", "bouh", "nuit"].some((n) => artUrl(`icons/${n}`));

export const PLAN_CARDS: PlanCard[] = [
  {
    id: "pro",
    name: "Pro",
    tagline: "L'essentiel, sans les interruptions.",
    features: [
      { icon: "noads", title: "Plus de pub vidéo", text: "Ni avant tes épisodes, ni avant tes téléchargements, ni en pop-up." },
      { icon: "download", title: "30 téléchargements par jour", text: "Trois fois plus qu'en gratuit. Le compteur repart à minuit UTC." },
      { icon: "bolt", title: "Téléchargements plus rapides", text: "Tes épisodes arrivent plus vite dans ta poche." },
      { icon: "select", title: "Sélection sans limite", text: "Coche toute une saison d'un coup, au lieu de 5 épisodes." },
      { icon: "screens", title: `${LIMITS.pro.sessions} écrans en même temps`, text: "Toi sur ton téléphone, quelqu'un d'autre sur le sien." },
      { icon: "profiles", title: `${LIMITS.pro.profiles} profils`, text: "Chacun son nom et sa photo." },
      { icon: "resume", title: "Reprise au bon moment", text: "Un épisode téléchargé repart 5 secondes avant ton arrêt." },
      { icon: "request", title: `${LIMITS.pro.requestsPerDay} demandes de titres par jour`, text: "Il manque un film ou un animé ? Demande-le." },
      ...(hasIcons ? [{ icon: "icons" as const, title: "Icônes d'app à débloquer", text: "Change l'icône de MagiStream sur ton écran d'accueil." }] : []),
    ],
    note: "Les annonces de nos partenaires restent affichées dans certaines pages.",
  },
  {
    id: "mage",
    name: "Mage",
    tagline: "Tout Pro, et plus aucune limite.",
    badge: "Le plus complet",
    features: [
      { icon: "crown", title: "Tout le plan Pro", text: "Chaque avantage de Pro est inclus." },
      { icon: "noads", title: "Zéro pub, partout", text: "Même les annonces de nos partenaires disparaissent." },
      { icon: "infinity", title: "Téléchargements illimités", text: "Aucun compteur, aucun jour à attendre." },
      { icon: "bolt", title: "Vitesse maximale", text: "Le téléchargement le plus rapide de l'app." },
      { icon: "screens", title: `${LIMITS.mage.sessions} écrans en même temps`, text: "Toute la maison regarde, personne n'est déconnecté." },
      { icon: "profiles", title: `${LIMITS.mage.profiles} profils`, text: "Un espace pour chaque membre de la famille." },
      { icon: "theme", title: "Thèmes Ivoire et Gris", text: "Change l'ambiance de toute l'app." },
      { icon: "request", title: "Demandes de titres illimitées", text: "Demande tout ce qui te passe par la tête." },
    ],
  },
];

/** Ouvre un lien https dans le navigateur du téléphone. */
export function openExternal(url: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const native = (window as any).MagiNative;
  if (typeof native?.openExternal === "function") native.openExternal(url);
  else window.open(url, "_blank", "noopener");
}
