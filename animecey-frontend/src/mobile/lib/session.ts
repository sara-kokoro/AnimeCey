/**
 * Appareil, session et plan.
 * - Chaque requête dit au serveur quel appareil parle (en-têtes X-Device-Id et X-Device-Name) : c'est ce qui permet de
 *   compter les écrans en même temps (1 gratuit, 2 Pro, 6 Mage) et de déconnecter le plus ancien au-delà.
 * - Si le serveur répond 401 « session_replaced » (ou « session_expired »), on déconnecte et on prévient la personne.
 * - Le plan est relu sur le serveur à l'ouverture et à chaque retour dans l'app (après un paiement, par exemple).
 */
import { useEffect } from "react";
import { toast } from "sonner";
import api from "@/api/axios";
import { useAuthStore, type AuthUser } from "@/stores/auth";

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

/** Relit le compte sur le serveur pour connaître le plan à jour. */
export function usePlanSync() {
  const authed = useAuthStore((s) => s.isAuthenticated);
  useEffect(() => {
    if (!authed) return;
    let stop = false;
    const refresh = async () => {
      try {
        const { data } = await api.get<AuthUser>("/auth/me");
        const cur = useAuthStore.getState().user;
        if (stop || !cur) return;
        if (data.plan !== cur.plan || data.plan_expires_at !== cur.plan_expires_at || data.role !== cur.role) {
          const wasFree = !cur.plan || cur.plan === "free";
          useAuthStore.getState().setUser({ ...cur, ...data });
          if (wasFree && (data.plan === "pro" || data.plan === "mage")) {
            toast.success("Ton plan est activé. Je redémarre pour retirer les pubs.");
            window.setTimeout(() => window.location.reload(), 1600);
          }
        }
      } catch {
        /* hors ligne : on garde le plan connu */
      }
    };
    void refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [authed]);
}
