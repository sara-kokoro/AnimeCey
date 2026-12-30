/** Publicité des comptes gratuits, uniquement avant une lecture en ligne ou un téléchargement. */
import { useEffect, useState } from "react";
import { create } from "zustand";
import { Crown, ExternalLink, Play, X } from "lucide-react";
import { Link } from "@/lib/router";
import { getEntitlements } from "@/lib/entitlements";
import { useAuthStore } from "@/stores/auth";
import { DAILY_LIMIT, remainingDownloads, requiresAd, utcDay } from "./lib/downloadRules";
import { cta } from "./ui";

const AD = "https://uplcm.com/4/11978082";
const useGate = create<{ done: ((ok: boolean) => void) | null }>(() => ({ done: null }));
export function adGate(): Promise<boolean> {
  if (!navigator.onLine) return Promise.resolve(false);
  if (!requiresAd(getEntitlements().plan)) return Promise.resolve(true);
  if (useGate.getState().done) return Promise.resolve(false);
  return new Promise((done) => useGate.setState({ done }));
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
  const [opened, setOpened] = useState(false);
  const [returned, setReturned] = useState(false);
  useEffect(() => { setOpened(false); setReturned(false); }, [done]);
  useEffect(() => {
    if (!done || !opened) return;
    const back = () => { if (document.visibilityState === "visible") setReturned(true); };
    window.addEventListener("focus", back);
    document.addEventListener("visibilitychange", back);
    return () => { window.removeEventListener("focus", back); document.removeEventListener("visibilitychange", back); };
  }, [done, opened]);
  if (!done) return null;
  const close = (ok: boolean) => { useGate.setState({ done: null }); done(ok); };
  const watch = () => {
    const native = (window as unknown as { MagiNative?: { openExternal?: (u: string) => void } }).MagiNative;
    if (native?.openExternal) { setOpened(true); native.openExternal(AD); }
    else { const popup = window.open(AD, "_blank"); if (popup) { popup.opener = null; setOpened(true); } }
  };
  return <div className="fixed inset-0 z-[110] bg-black/85 grid items-end p-4" role="dialog" aria-modal="true" aria-labelledby="gate-title">
    <div className="relative magi-glass rounded-[30px] p-6">
      <button onClick={() => close(false)} aria-label="Fermer la publicité" className="absolute right-4 top-4 w-11 h-11 grid place-items-center"><X /></button>
      <span className="w-14 h-14 grid place-items-center rounded-2xl bg-primary/15 text-primary"><Play /></span>
      <h2 id="gate-title" className="mt-5 font-display font-black text-[28px] leading-tight">Une pub. Puis ton épisode.</h2>
      <p className="mt-3 text-foreground/85 leading-relaxed">Regarde d’abord cette publicité pour continuer, ou offre-toi Premium à petit prix.</p>
      <button className={`${cta} mt-5`} onClick={returned ? () => close(true) : watch}>{returned ? "Continuer sur MagiStream" : opened ? "Rouvrir la publicité" : "Regarder la publicité"}<ExternalLink className="w-5 h-5" /></button>
      {opened && !returned && <p className="mt-3 text-sm text-center text-muted-foreground" role="status">Reviens dans l’app après la publicité pour continuer.</p>}
      <Link to="/plans" onClick={() => close(false)} className="mt-4 min-h-12 flex items-center justify-center gap-2 font-extrabold text-primary"><Crown className="w-5 h-5" />Premium dès 600 F / mois</Link>
    </div>
  </div>;
}
