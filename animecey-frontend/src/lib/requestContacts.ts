/** Coordonnées gardées 7 jours dans le navigateur pour ne pas les retaper à chaque demande. */
const KEY = "magi_request_contact";
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface SavedContact {
  channel: "email" | "telegram";
  email?: string;
  telegram?: string;
}

export function loadContact(): SavedContact | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const { v, exp } = JSON.parse(raw) as { v: SavedContact; exp: number };
    if (!exp || Date.now() > exp) {
      localStorage.removeItem(KEY);
      return null;
    }
    return v;
  } catch {
    return null;
  }
}

export function saveContact(v: SavedContact) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ v, exp: Date.now() + TTL_MS }));
  } catch {
    /* stockage indisponible : tant pis */
  }
}

export function forgetContact() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* rien */
  }
}
