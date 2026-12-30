/** Thèmes de l'app : Sombre pour tout le monde, Blanc ivoire et Gris avec le plan Mage. */
import { create } from "zustand";

export type Theme = "sombre" | "ivoire" | "gris";

export const THEMES: { id: Theme; name: string; swatch: [string, string] }[] = [
  { id: "sombre", name: "Sombre", swatch: ["#0d0d0d", "#f9700e"] },
  { id: "ivoire", name: "Blanc ivoire", swatch: ["#f6efe0", "#f9700e"] },
  { id: "gris", name: "Gris", swatch: ["#2b2d33", "#f9700e"] },
];

const KEY = "magi:theme";

function read(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return v === "ivoire" || v === "gris" ? v : "sombre";
  } catch {
    return "sombre";
  }
}

export const useTheme = create<{ theme: Theme; set: (t: Theme) => void }>((set) => ({
  theme: read(),
  set: (theme) => {
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      /* choix valable jusqu'à la fermeture */
    }
    set({ theme });
  },
}));

export function applyTheme(t: Theme) {
  const el = document.documentElement;
  if (t === "sombre") el.removeAttribute("data-theme");
  else el.setAttribute("data-theme", t);
}
