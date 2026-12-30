/** Pub avant visionnage et téléchargement (comptes gratuits) et quota de téléchargements par jour (UTC). */
import { useState } from "react";
import { create } from "zustand";
import { Link } from "@/lib/router";
import { getEntitlements } from "@/lib/entitlements";
import { cta } from "./ui";

const AD = "https://uplcm.com/4/11978082";
const useGate = create<{ done: ((ok: boolean) => void) | null }>(() => ({ done: null }));

export function adGate(): Promise<boolean> {
  if (getEntitlements().plan !== "free" || !navigator.onLine) return Promise.resolve(true);
  useGate.getState().done?.(false);
  return new Promise((done) => useGate.setState({ done }));
}

const key = () => `magi:dl:${new Date().toISOString().slice(0, 10)}`;
const used = () => Number(localStorage.getItem(key())) || 0;
export const downloadsLeft = () => Math.max(0, { free: 10, pro: 30, mage: Infinity }[getEntitlements().plan] - used());
export const countDownloads = (n: number) => localStorage.setItem(key(), String(used() + n));
export const QUOTA_MSG = "Limite du jour atteinte (retour à zéro à minuit UTC). Pro : 30 par jour. Mage : illimité.";

export function AdGate() {
  const done = useGate((s) => s.done);
  const [seen, setSeen] = useState(false);
  if (!done) return null;
  const close = (ok: boolean) => { done(ok); setSeen(false); useGate.setState({ done: null }); };
  const watch = () => {
    const native = (window as unknown as { MagiNative?: { openExternal?: (u: string) => void } }).MagiNative;
    if (native?.openExternal) native.openExternal(AD); else window.open(AD, "_blank");
    setTimeout(() => setSeen(true), 3000);
  };
  return (
    <div className="fixed inset-0 z-[100] bg-background/90 grid items-end p-4" role="dialog">
      <div className="rounded-[28px] bg-surface border border-border p-6">
        <h2 className="font-display font-black text-[25px] leading-tight">Une petite pub et c'est parti</h2>
        <p className="mt-2 text-muted-foreground">Regarde d'abord cette publicité pour continuer, ou offre-toi Premium à petit prix.</p>
        <button className={`${cta} mt-5`} onClick={() => (seen ? close(true) : watch())}>{seen ? "Continuer" : "Voir la publicité"}</button>
        <Link to="/plans" onClick={() => close(false)} className="mt-3 h-12 grid place-items-center font-extrabold text-primary">Passer Premium, sans pub</Link>
        <button onClick={() => close(false)} className="w-full h-10 font-bold text-muted-foreground">Annuler</button>
      </div>
    </div>
  );
}
