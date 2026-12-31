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
export const PLAN_CARDS: PlanCard[] = [
  { id: "pro", name: "Pro", tagline: "Ton univers, sans publicité.", features: [
    { icon: "noads", title: "Toutes les publicités retirées", text: "Profite de MagiStream sans interruption publicitaire." },
    { icon: "icons", title: "3 icônes d’application", text: "Personnalise MagiStream sur ton écran d’accueil." },
    { icon: "screens", title: "2 sessions simultanées", text: "Deux appareils peuvent regarder en même temps." },
    { icon: "request", title: "15 demandes par jour", text: "Demande les titres qui manquent au catalogue." },
  ] },
  { id: "mage", name: "Mage", tagline: "Tout Pro, avec ta touche de magie.", badge: "Le plus complet", features: [
    { icon: "crown", title: "Tout le plan Pro", text: "Sans publicités, avec les icônes à débloquer." },
    { icon: "download", title: "Exporter vers la galerie", text: "Garde tes téléchargements dans ta galerie." },
    { icon: "theme", title: "Blanc ivoire et Gris", text: "Choisis l’ambiance de ton application." },
    { icon: "screens", title: "6 sessions simultanées", text: "Jusqu’à six appareils regardent en même temps." },
    { icon: "request", title: "Demandes illimitées", text: "Demande les titres qui te font envie." },
  ] },
];

/** Ouvre un lien https dans le navigateur du téléphone. */
export function openExternal(url: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const native = (window as any).MagiNative;
  if (typeof native?.openExternal === "function") native.openExternal(url);
  else window.open(url, "_blank", "noopener");
}
