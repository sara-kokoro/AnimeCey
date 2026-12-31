/** Bouh accompagne chaque écran, sans lire de données privées ni prétendre être une IA. */
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useLocation } from "@/lib/router";
import { Ghost } from "./art/Mascots";
import { usePrefs } from "./lib/prefs";

const LINES: Record<string, string[]> = {
  search: ["Maki cherche le titre. Moi, je cherche les popcorns.", "Essaie aussi le titre original : certains animés jouent à cache-cache.", "Un genre, une envie… on va trouver ton univers."],
  watch: ["Promis, pas de spoiler. J’ai signé avec Maki.", "Je reste discret : le héros va parler.", "Si ça coupe, essaie un autre serveur. Moi, je ne coupe que les blagues."],
  catalogue: ["Les affiches cachent des mondes. Choisis ton portail.", "Maki conseille un genre. Moi, je vote pour un peu de surprise."],
  default: ["Encore un épisode ? Je n’ai rien entendu.", "Maki est ton guide. Moi, son petit imprévu.", "Je ne vole pas les popcorns. Je les fais disparaître.", "Le bouton Surprends-moi ? Une très bonne idée. Je n’y suis pour rien.", "Un fantôme ne dort pas : il met sa série en pause.", "Je suis là si tu cherches ta prochaine aventure."],
};
export function Prank() {
  const on = usePrefs((s) => s.pranks);
  const { pathname } = useLocation();
  const [peek, setPeek] = useState(false);
  const [joke, setJoke] = useState<string | null>(null);
  const key = pathname.startsWith("/search") ? "search" : pathname.startsWith("/watch") ? "watch" : pathname.startsWith("/catalogue") ? "catalogue" : "default";
  const allowed = !/^\/(auth|paiement|plans|code|admin)/.test(pathname);
  useEffect(() => {
    setPeek(false); setJoke(null);
    if (!on || !allowed) return;
    const show = () => { setPeek(true); setJoke(LINES[key][Math.floor(Math.random() * LINES[key].length)]); };
    const start = window.setTimeout(show, key === "watch" ? 35_000 : 12_000);
    const repeat = window.setInterval(() => { if (document.visibilityState === "visible") show(); }, key === "watch" ? 180_000 : 90_000);
    return () => { clearTimeout(start); clearInterval(repeat); };
  }, [on, allowed, key, pathname]);
  useEffect(() => {
    if (!peek) return;
    const t = setTimeout(() => { setPeek(false); setJoke(null); }, 7000);
    return () => clearTimeout(t);
  }, [peek, joke]);
  return <AnimatePresence>{on && allowed && peek && <motion.button key="bouh" initial={{ x: 130, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 130, opacity: 0 }} transition={{ type: "spring", stiffness: 180, damping: 18 }} onClick={() => { setPeek(false); setJoke(null); }} aria-label="Fermer la bulle de Bouh" className="fixed right-2 bottom-[104px] z-40 flex items-end max-w-[90vw]">
    {joke && <span className="mb-10 max-w-[218px] rounded-2xl rounded-br-sm bg-foreground text-background text-left text-[14px] leading-snug font-semibold px-4 py-3 shadow-xl">{joke}</span>}
    <Ghost size={76} eyes="wink" pose="coucou" />
  </motion.button>}</AnimatePresence>;
}
