import { useState, type ReactNode } from "react";
import { Play } from "lucide-react";
import { VastPreroll } from "@/components/player/VastPreroll";
import { RICHADS } from "@/config/ads";

/**
 * Pré-roll RichAds devant le lecteur (ServCey ou iframe). À placer dans le cadre du lecteur.
 * Donner `key={id de l'épisode}` : changer de serveur ne rejoue pas la pub.
 * Aucune pub disponible ou erreur : l'épisode démarre.
 */
export function PrerollGate({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [phase, setPhase] = useState<"idle" | "ad" | "done">("idle");
  const url = RICHADS.preroll.trim();

  if (!enabled || !url || phase === "done" || !navigator.onLine) return <>{children}</>;
  if (phase === "ad") return <VastPreroll url={url} onDone={() => setPhase("done")} />;

  // Le clic du visiteur permet à la pub de démarrer avec le son.
  return (
    <div className="absolute inset-0 z-30 bg-black flex items-center justify-center">
      <button
        type="button"
        onClick={() => setPhase("ad")}
        className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-body font-semibold text-primary-foreground"
      >
        <Play className="h-5 w-5 fill-current" />
        Lancer la lecture
      </button>
    </div>
  );
}
