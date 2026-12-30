/**
 * Mode TV : plein écran en paysage. L'état vit ici, pas dans le lecteur : l'épisode suivant reste en plein écran.
 * App Android : MainActivity tourne l'écran et masque les barres (MagiNative.setFullscreen).
 * Navigateur : plein écran + verrouillage paysage, sinon le cadre est tourné à 90°.
 */
import { create } from "zustand";

export const useTv = create<{ on: boolean; rotated: boolean }>(() => ({ on: false, rotated: false }));

type Native = { setFullscreen?: (on: boolean) => void; keepAwake?: (on: boolean) => void };
const native = () => (window as unknown as { MagiNative?: Native }).MagiNative;
type Lockable = ScreenOrientation & { lock?: (o: string) => Promise<void> };

async function landscape(): Promise<boolean> {
  try {
    const o = screen.orientation as Lockable;
    if (!o?.lock) return false;
    await o.lock("landscape");
    return true;
  } catch { return false; }
}

export async function enterTv() {
  if (useTv.getState().on) return;
  useTv.setState({ on: true, rotated: false });
  document.documentElement.classList.add("magi-tv-on");
  const n = native();
  if (typeof n?.setFullscreen === "function") {
    n.setFullscreen(true);
    // Sécurité : si le téléphone n'a pas tourné, on tourne le cadre.
    window.setTimeout(() => { if (useTv.getState().on && window.innerHeight > window.innerWidth) useTv.setState({ rotated: true }); }, 900);
    return;
  }
  try { await document.documentElement.requestFullscreen(); } catch { /* refusé : le cadre couvre quand même la page */ }
  const turned = await landscape();
  if (useTv.getState().on && !turned) useTv.setState({ rotated: true });
}

export function leaveTv() {
  if (!useTv.getState().on) return;
  useTv.setState({ on: false, rotated: false });
  document.documentElement.classList.remove("magi-tv-on");
  native()?.setFullscreen?.(false);
  try { screen.orientation?.unlock?.(); } catch { /* non disponible */ }
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
}
export const toggleTv = () => (useTv.getState().on ? leaveTv() : void enterTv());
export const keepAwake = (on: boolean) => native()?.keepAwake?.(on);

/** Lecteurs externes : leur propre bouton plein écran passe aussi en paysage. */
export function followFullscreen() {
  const tag = document.fullscreenElement?.tagName;
  if (tag === "IFRAME" || tag === "VIDEO") { native()?.setFullscreen?.(true); void landscape(); }
  else if (!document.fullscreenElement) {
    if (useTv.getState().on) { if (!native()?.setFullscreen) leaveTv(); }
    else { native()?.setFullscreen?.(false); try { screen.orientation?.unlock?.(); } catch { /* non disponible */ } }
  }
}
