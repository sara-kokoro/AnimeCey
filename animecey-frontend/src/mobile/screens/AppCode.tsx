/** « J'ai un code » : un code est un plan payé d'avance, à coller ici. */
import { useState } from "react";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import api, { getApiError } from "@/api/axios";
import { SOCIAL } from "@/config/social";
import { PLAN_NAME, planOf, untilLabel } from "@/lib/entitlements";
import { Link, useNavigate } from "@/lib/router";
import { useAuthStore, type AuthUser } from "@/stores/auth";
import { Navbar } from "../AppBar";
import { Fox, Pair } from "../art/Mascots";
import { openExternal } from "../lib/plans";
import { Empty, cta } from "../ui";

function Step({ n, title, children }: { n: number; title: string; children?: React.ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="shrink-0 w-9 h-9 rounded-full bg-primary text-primary-foreground font-display font-black text-[17px] grid place-items-center">{n}</span>
      <div className="flex-1 min-w-0 pt-1">
        <p className="font-bold text-[16.5px] leading-snug">{title}</p>
        {children}
      </div>
    </li>
  );
}

export default function AppCode() {
  const nav = useNavigate();
  const authed = useAuthStore((s) => s.isAuthenticated);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<AuthUser | null>(null);
  const clean = code.replace(/\s+/g, "").toUpperCase();

  const redeem = async () => {
    if (clean.length < 6 || busy) return;
    setBusy(true);
    try {
      const { data } = await api.post<AuthUser | { user: AuthUser }>("/plans/redeem", { code: clean });
      const fresh = ("user" in data ? data.user : data) as AuthUser;
      const cur = useAuthStore.getState().user;
      if (cur) useAuthStore.getState().setUser({ ...cur, ...fresh });
      setDone(fresh);
    } catch (e) {
      const res = (e as { response?: { status?: number } }).response;
      toast.error(!res ? "Pas de réseau. Réessaie dans un instant." : res.status === 404 ? "Ce code n'existe pas. Vérifie chaque caractère." : getApiError(e, "Ce code ne marche pas."));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    const { id, until } = planOf(done);
    return (
      <div className="min-h-screen bg-background grid content-center">
        <Empty
          eyes="happy"
          pose="victoire"
          title="C'est activé."
          text={id === "free" ? "Ton code a été accepté." : `Plan ${PLAN_NAME[id]} jusqu'au ${untilLabel(until)}. Les pubs s'en vont, les téléchargements accélèrent.`}
        >
          <button className={cta} onClick={() => window.location.replace("/")}>C'est parti</button>
        </Empty>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="pt-24 px-5 pb-40">
        <div className="flex justify-center">
          <Pair name="cadeau" size={220}><Fox size={150} pose="cle" eyes="happy" /></Pair>
        </div>
        <h1 className="mt-3 font-display font-black text-[36px] leading-[1.02] tracking-[-1.4px] text-center">Un code ? On l'active.</h1>
        <p className="mt-3 text-center text-[16px] leading-relaxed text-foreground/80">Un code, c'est un plan payé d'avance. Tu l'achètes une fois, tu le colles ici, et c'est tout.</p>

        <ol className="mt-8 space-y-5">
          <Step n={1} title="Choisis ton plan et ta durée.">
            <Link to="/plans" className="mt-1.5 inline-block font-extrabold text-primary">Voir les plans</Link>
          </Step>
          <Step n={2} title="Paie par Mobile Money, puis demande ton code à l'équipe.">
            {SOCIAL.telegram && (
              <button onClick={() => openExternal(SOCIAL.telegram)} className="mt-2 inline-flex items-center gap-2 h-10 px-4 rounded-full border border-foreground/30 font-bold text-[14px]"><Send className="w-4 h-4" />Écrire sur Telegram</button>
            )}
          </Step>
          <Step n={3} title="Colle ton code ici. Ton plan s'active tout de suite." />
        </ol>

        <p className="mt-7 rounded-2xl bg-surface border border-border p-4 text-[14.5px] leading-relaxed text-foreground/85">
          Bon à savoir : un code ne marche qu'une seule fois. Si tu as déjà un plan, la durée du code s'ajoute à ce qu'il te reste.
        </p>

        {authed ? (
          <div className="mt-7">
            <label htmlFor="magi-code" className="block font-bold text-[15px]">Ton code</label>
            <input
              id="magi-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void redeem(); }}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              maxLength={48}
              placeholder="Colle ton code ici"
              className="mt-2 w-full h-14 rounded-2xl bg-surface border border-border px-4 font-display font-black text-[20px] tracking-[2px] uppercase placeholder:normal-case placeholder:tracking-normal placeholder:font-medium placeholder:text-[16px] placeholder:text-muted-foreground"
            />
            <button onClick={() => void redeem()} disabled={clean.length < 6 || busy} className={`${cta} mt-4`}>
              {busy && <Loader2 className="w-5 h-5 animate-spin" />}Activer mon code
            </button>
          </div>
        ) : (
          <div className="mt-7">
            <p className="text-[15px] leading-relaxed text-foreground/80">Connecte-toi d'abord : le code s'ajoute à ton compte.</p>
            <button onClick={() => nav("/auth")} className={`${cta} mt-4`}>Me connecter</button>
          </div>
        )}
      </div>
    </div>
  );
}
