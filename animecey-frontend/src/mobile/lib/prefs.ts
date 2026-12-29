/** Petits réglages de l'app, gardés sur le téléphone. */
import { create } from "zustand";

function read(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === "1";
  } catch {
    return fallback;
  }
}
interface Prefs {
  intro: boolean;
  pranks: boolean;
  set: (k: "intro" | "pranks", v: boolean) => void;
}
export const usePrefs = create<Prefs>((set) => ({
  intro: read("magi:intro", true),
  pranks: read("magi:pranks", true),
  set: (k, v) => {
    try {
      localStorage.setItem(`magi:${k}`, v ? "1" : "0");
    } catch {
      /* réglage valable jusqu'à la fermeture */
    }
    set({ [k]: v } as Partial<Prefs>);
  },
}));
