/** Message affiché quand le compte a été déconnecté parce qu'il est utilisé sur un autre appareil. */
import { useEffect, useState } from "react";
import { useNavigate } from "@/lib/router";
import { Empty, cta } from "./ui";

export function SessionNotice() {
  const navigate = useNavigate();
  const [kind, setKind] = useState<string | null>(null);
  useEffect(() => {
    const read = () => {
      try {
        setKind(sessionStorage.getItem("magi:kicked"));
      } catch {
        /* rien à afficher */
      }
    };
    read();
    window.addEventListener("magi:session-ended", read);
    return () => window.removeEventListener("magi:session-ended", read);
  }, []);
  if (!kind) return null;
  const close = () => {
    try {
      sessionStorage.removeItem("magi:kicked");
    } catch {
      /* sans effet */
    }
    setKind(null);
  };
  const replaced = kind === "session_replaced";
  return (
    <div className="fixed inset-0 z-[90] bg-background/95 backdrop-blur-md grid content-center" role="alertdialog" aria-modal="true">
      <Empty
        eyes="sad"
        title={replaced ? "Quelqu'un a pris ta place." : "Ta session s'est terminée."}
        text={replaced ? "Ton compte a atteint son nombre d'écrans en même temps : un autre appareil vient de se connecter, alors j'ai déconnecté celui-ci. Pro passe à 2 écrans, Mage à 6." : "Reconnecte-toi pour reprendre là où tu en étais."}
      >
        <button className={cta} onClick={() => { close(); navigate("/auth"); }}>Me reconnecter</button>
        {replaced && <button className="mt-2 w-full h-12 font-bold" onClick={() => { close(); navigate("/plans"); }}>Voir les plans</button>}
        <button className="mt-1 w-full h-12 font-bold text-foreground/70" onClick={close}>Plus tard</button>
      </Empty>
    </div>
  );
}
