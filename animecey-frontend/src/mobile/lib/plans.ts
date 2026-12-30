/** Les plans payants de l'app : prix, durées et textes de la page des plans. Les droits eux-mêmes : src/lib/entitlements.ts */
import { LIMITS } from "@/lib/entitlements";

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
export const money = (n: number) => `${n.toLocaleString("fr-FR")} F`;

export interface PlanCard {
  id: PaidPlan;
  name: string;
  tagline: string;
  badge?: string;
  features: string[];
}

export const PLAN_CARDS: PlanCard[] = [
  {
    id: "pro",
    name: "Pro",
    tagline: "L'essentiel, sans les interruptions.",
    features: [
      "Plus de pubs vidéo ni de pop-ups",
      "Les annonces de nos partenaires restent",
      "30 téléchargements par jour · reset à minuit UTC",
      "Sélection d’épisodes illimitée",
      "Téléchargements plus rapides",
      `${LIMITS.pro.sessions} écrans en même temps, ${LIMITS.pro.profiles} profils`,
      "3 icônes d'app à débloquer",
      "Un épisode téléchargé reprend 5 secondes avant ton arrêt",
      `${LIMITS.pro.requestsPerDay} demandes de titres par jour`,
    ],
  },
  {
    id: "mage",
    name: "Mage",
    tagline: "Tout Pro, plus tout le reste.",
    badge: "Le plus complet",
    features: [
      "Tout le plan Pro",
      "Zéro pub, sous toutes ses formes",
      "Téléchargements illimités chaque jour",
      "Sélection d’épisodes illimitée",
      "Téléchargements extrêmement rapides",
      `${LIMITS.mage.sessions} écrans en même temps, ${LIMITS.mage.profiles} profils`,
      "Export vers la galerie",
      "Thèmes Blanc ivoire et Gris",
      "Demandes de titres illimitées",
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
