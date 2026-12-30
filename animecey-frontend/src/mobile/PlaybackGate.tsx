/** Publicité vidéo RichAds des comptes gratuits avant un téléchargement, et quota du jour. */
import { create } from "zustand";
import { Crown, X } from "lucide-react";
import { Link } from "@/lib/router";
import { getEntitlements } from "@/lib/entitlements";
import { useAuthStore } from "@/stores/auth";
import { DAILY_LIMIT, remainingDownloads, requiresAd, utcDay } from "./lib/downloadRules";
import { VastPreroll } from "@/components/player/VastPreroll";
import { RICHADS } from "@/config/ads";

let requests = 0;
const useGate = create<{ done: ((ok: boolean) => void) | null; id: number }>(() => ({ done: null, id: 0 }));
export function adGate(): Promise<boolean> {
  if (!navigator.onLine) return Promise.resolve(false);
  if (!requiresAd(getEntitlements().plan)) return Promise.resolve(true);
  if (useGate.getState().done) return Promise.resolve(false);
  return new Promise((done) => useGate.setState({ done, id: ++requests }));
}
const key = () => `magi:dl:${useAuthStore.getState().user?.id ?? 0}:${utcDay()}`;
const used = () => {
  try { const n = Number(localStorage.getItem(key())); return Number.isFinite(n) && n >= 0 ? n : DAILY_LIMIT[getEntitlements().plan]; }
  catch { return DAILY_LIMIT[getEntitlements().plan]; }
};
export const downloadsLeft = () => remainingDownloads(getEntitlements().plan, used());
export const countDownloads = (n: number) => {
  if (getEntitlements().plan === "mage") return;
  try { localStorage.setItem(key(), String(used() + n)); }
  catch { throw new Error("Le compteur n’a pas pu être enregistré. Libère un peu d’espace puis réessaie."); }
};
export const QUOTA_MSG = "Limite du jour atteinte. Remise à zéro à minuit UTC. Pro : 30/jour. Mage : illimité.";

export function AdGate() {
  const done = useGate((s) => s.done);
  const id = useGate((s) => s.id);
  if (!done) return null;
  const close = (ok: boolean) => { useGate.setState({ done: null }); done(ok); };
  return <div className="fixed inset-0 z-[110] bg-black flex flex-col items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Publicité">
    <button onClick={() => close(false)} aria-label="Annuler le téléchargement" className="absolute right-4 top-4 w-11 h-11 grid place-items-center"><X /></button>
    <div className="relative w-full max-w-3xl aspect-video rounded-2xl overflow-hidden">
      <VastPreroll key={id} url={RICHADS.preroll} onDone={() => close(true)} />
    </div>
    <p className="mt-4 text-sm text-muted-foreground text-center">Ton téléchargement démarre après la publicité.</p>
    <Link to="/plans" onClick={() => close(false)} className="mt-4 min-h-12 flex items-center justify-center gap-2 font-extrabold text-primary"><Crown className="w-5 h-5" />Premium, sans pub</Link>
  </div>;
}
