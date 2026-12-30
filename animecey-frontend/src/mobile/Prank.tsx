/** Bouh passe la tête de temps en temps sur l'accueil. On peut le couper dans « Moi ». */
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Ghost } from "./art/Mascots";
import { usePrefs } from "./lib/prefs";

const JOKES = [
  "J'ai regardé la fin. Tu veux savoir ? Non ? Tant pis.",
  "Je suis un fantôme : je ne finis jamais mes séries, je les hante.",
  "Encore un épisode, tu avais dit. Il y a quatre épisodes.",
  "Maki dit que je triche au Surprends-moi. C'est vrai.",
  "Bouh. Voilà, c'est fait, je peux retourner dormir.",
  "Tes popcorns ? Quels popcorns ?",
];
let shown = false;

export function Prank() {
  const on = usePrefs((s) => s.pranks);
  const [peek, setPeek] = useState(false);
  const [joke, setJoke] = useState<string | null>(null);
  useEffect(() => {
    if (!on || shown) return;
    const a = setTimeout(() => { shown = true; setPeek(true); }, 14_000);
    return () => clearTimeout(a);
  }, [on]);
  useEffect(() => {
    if (!peek) return;
    const t = setTimeout(() => { setPeek(false); setJoke(null); }, joke ? 5200 : 7000);
    return () => clearTimeout(t);
  }, [peek, joke]);
  return (
    <AnimatePresence>
      {peek && (
        <motion.button key="p" initial={{ x: 110 }} animate={{ x: joke ? 0 : 42 }} exit={{ x: 130 }} transition={{ type: "spring", stiffness: 180, damping: 16 }} onClick={() => setJoke(JOKES[Math.floor(Math.random() * JOKES.length)])} aria-label="Toucher Bouh" className="fixed right-0 bottom-[104px] z-40 flex items-end">
          {joke && <motion.span initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="mb-14 max-w-[210px] rounded-2xl rounded-br-sm bg-foreground text-background text-left text-[14px] leading-snug font-semibold px-4 py-3">{joke}</motion.span>}
          <Ghost size={92} eyes={joke ? "happy" : "wink"} pose={joke ? "rit" : "coucou"} />
        </motion.button>
      )}
    </AnimatePresence>
  );
}
