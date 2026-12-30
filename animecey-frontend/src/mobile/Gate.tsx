/** Quota de téléchargements par jour (UTC) des comptes. La pub par lien direct a été retirée. */
import { getEntitlements } from "@/lib/entitlements";

export function adGate(): Promise<boolean> {
  return Promise.resolve(true);
}

const key = () => `magi:dl:${new Date().toISOString().slice(0, 10)}`;
const used = () => Number(localStorage.getItem(key())) || 0;
export const downloadsLeft = () => Math.max(0, { free: 10, pro: 30, mage: Infinity }[getEntitlements().plan] - used());
export const countDownloads = (n: number) => localStorage.setItem(key(), String(used() + n));
export const QUOTA_MSG = "Limite du jour atteinte (retour à zéro à minuit UTC). Pro : 30 par jour. Mage : illimité.";
