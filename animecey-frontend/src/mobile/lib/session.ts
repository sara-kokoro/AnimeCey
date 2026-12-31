/**
 * Appareil, session et plan.
 * - Chaque requête dit au serveur quel appareil parle (en-têtes X-Device-Id et X-Device-Name) : c'est ce qui permet de
 *   compter les écrans en même temps (1 gratuit, 2 Pro, 6 Mage) et de déconnecter le plus ancien au-delà.
 * - Si le serveur répond 401 « session_replaced » (ou « session_expired »), on déconnecte et on prévient la personne.
 * - Le plan est relu sur le serveur à l'ouverture et à chaque retour dans l'app (après un paiement, par exemple).
 */
import { useEffect } from "react";
import api from "@/api/axios";
import { planOf } from "@/lib/entitlements";
import { useAuthStore, type AuthUser } from "@/stores/auth";
import { celebrate } from "../Celebration";

const DEVICE_KEY = "magi:device";

export function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return "inconnu";
  }
}

/** « Pixel 7 », « SM-A515F »… lu dans le user-agent d'Android. */
export function deviceName(): string {
  const m = /Android [\d.]+; ([^;)]+?)(?: Build|\))/.exec(navigator.userAgent);
  return (m?.[1] ?? "Android").slice(0, 60);
}

let installed = false;

export function installSession() {
  if (installed) return;
  installed = true;
  api.interceptors.request.use((cfg) => {
    cfg.headers["X-Device-Id"] = deviceId();
    cfg.headers["X-Device-Name"] = deviceName();
    return cfg;
  });
  api.interceptors.response.use(
    (res) => res,
    (err) => {
      const detail = err?.response?.data?.detail;
      const code = typeof detail === "string" ? detail : detail?.code;
      if (err?.response?.status === 401 && (code === "session_replaced" || code === "session_expired")) {
        useAuthStore.getState().logout();
        try {
          sessionStorage.setItem("magi:kicked", code);
        } catch {
          /* le message ne sera pas affiché, la déconnexion a bien eu lieu */
        }
        window.dispatchEvent(new Event("magi:session-ended"));
      }
      return Promise.reject(err);
    },
  );
}

const RANK = { free: 0, pro: 1, mage: 2 } as const;

/** Relit le compte. Un plan qui vient de s'activer (ou de se prolonger) déclenche l'écran de félicitations. */
export async function refreshPlan(): Promise<void> {
  const { data } = await api.get<AuthUser>("/auth/me");
  const cur = useAuthStore.getState().user;
  if (!cur || cur.id !== data.id) return;
  if (data.plan === cur.plan && data.plan_expires_at === cur.plan_expires_at && data.role === cur.role) return;
  const before = planOf(cur);
  const after = planOf(data);
  useAuthStore.getState().setUser({ ...cur, ...data });
  const longer = after.id !== "free" && after.id === before.id && !!after.until && !!before.until && after.until > before.until;
  if (RANK[after.id] > RANK[before.id] || longer) celebrate(after.id, after.until);
}

/** Relit le plan à l'ouverture et à chaque retour dans l'app (après un paiement, par exemple). */
export function usePlanSync() {
  const authed = useAuthStore((s) => s.isAuthenticated);
  useEffect(() => {
    if (!authed) return;
    const refresh = () => void refreshPlan().catch(() => undefined); // hors ligne : on garde le plan connu
    refresh();
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    const heartbeat = window.setInterval(onVisible, 60_000);
    return () => { document.removeEventListener("visibilitychange", onVisible); window.clearInterval(heartbeat); };
  }, [authed]);
}
