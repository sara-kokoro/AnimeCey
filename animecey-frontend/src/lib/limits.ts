/**
 * Limites du plan. L'app enregistre une fonction qui ouvre le pop-up « plan supérieur » (voir src/mobile/Paywall.tsx).
 * Sur le site, personne n'écoute : announceLimit renvoie false et le message habituel s'affiche.
 */
export type LimitKind = "downloads" | "selection" | "profiles" | "themes" | "icons" | "requests";

let listener: ((kind: LimitKind) => void) | null = null;

export function onLimit(fn: ((kind: LimitKind) => void) | null) {
  listener = fn;
}

export function announceLimit(kind: LimitKind): boolean {
  if (!listener) return false;
  listener(kind);
  return true;
}

export class LimitError extends Error {
  readonly kind: LimitKind;
  constructor(kind: LimitKind, message: string) {
    super(message);
    this.name = "LimitError";
    this.kind = kind;
  }
}

/** true si l'erreur est une limite du plan et que le pop-up s'est ouvert : l'appelant n'affiche alors rien d'autre. */
export const handledLimit = (e: unknown) => e instanceof LimitError && announceLimit(e.kind);
