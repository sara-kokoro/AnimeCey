/** Les plans de l'app : Gratuit, Pro et Mage. Paiement unique pour la durée choisie, sans renouvellement automatique. */
import { useState } from "react";
import { motion } from "framer-motion";
import { Check, Crown, KeyRound, Loader2, Sparkles, CloudDownload, ShieldCheck, Users } from "lucide-react";
import { toast } from "sonner";
import api, { getApiError } from "@/api/axios";
import { LIMITS, PLAN_NAME, untilLabel, useEntitlements } from "@/lib/entitlements";
import { useNavigate } from "@/lib/router";
import { useAuthStore } from "@/stores/auth";
import { Navbar } from "../AppBar";
import { NightScene } from "../art/NightScene";
import fond from "../img/paywall/fond.jpg";
import { artUrl } from "../art/img";
import { DISCOUNT, PERIODS, PLAN_CARDS, money, openExternal, perMonth, priceFor, type PaidPlan } from "../lib/plans";
import { cta } from "../ui";

function Hero() {
  return (
    <header className="relative h-[370px] overflow-hidden magi-plans-hero">
      <img src={fond} alt="" className="absolute inset-0 w-full h-full object-cover" />
      <div className="absolute inset-0 bg-linear-to-t from-background via-background/40 to-background/10" /><div className="absolute top-24 left-5 right-5 flex items-center gap-2 text-xs font-black tracking-[3px] text-white"><Crown className="w-5 h-5 text-primary" />MAGISTREAM PREMIUM</div>
    </header>
  );
}

export default function AppPlans() {
  const nav = useNavigate();
  const authed = useAuthStore((s) => s.isAuthenticated);
  const { plan, until, paid } = useEntitlements();
  const [months, setMonths] = useState<number>(1);
  const [pick, setPick] = useState<PaidPlan | null>(null);
  const [busy, setBusy] = useState(false);

  const checkout = async (target: PaidPlan) => {
    setBusy(true);
    try {
      const { data } = await api.post<{ pay_url?: string; message?: string }>("/plans/checkout", { plan: target, months });
      if (data.pay_url) {
        openExternal(data.pay_url);
        toast.success("Paiement ouvert. Reviens ici ensuite : ton plan s'active tout seul.");
      } else {
        toast.info(data.message ?? "Demande enregistrée.");
      }
      setPick(null);
    } catch (e) {
      const res = (e as { response?: { status?: number } }).response;
      if (!res) toast.error("Pas de réseau. Réessaie dans un instant.");
      else if (res.status === 404 || res.status === 405) {
        toast.info("Le paiement en ligne arrive bientôt. En attendant, prends un code auprès de l'équipe.");
        setPick(null);
        nav("/code");
      } else toast.error(getApiError(e, "Paiement impossible pour l'instant."));
    } finally {
      setBusy(false);
    }
  };

  const periodLabel = (m: number) => PERIODS.find((p) => p.months === m)?.label.toLowerCase() ?? "";

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <Hero />
      <div className="px-5 -mt-24 relative pb-40">
        <h1 className="font-display font-black text-[36px] leading-[1.02] tracking-[-1.4px]">Moins de limites.<br /><span className="text-primary">Plus de magie.</span></h1>
        <p className="mt-3 text-[16px] leading-relaxed text-foreground/80">Tes soirées méritent mieux qu’une interruption. Débloque les profils, des sélections illimitées et plus de téléchargements chaque jour.</p>

        <div className="mt-6 grid grid-cols-3 gap-2 text-center">{[{ Icon: ShieldCheck, label: "Sans pub vidéo" }, { Icon: CloudDownload, label: "Plus d’épisodes" }, { Icon: Users, label: "Plus de profils" }].map(({ Icon, label }) => <div key={label} className="rounded-2xl bg-surface/80 border border-border p-3"><Icon className="w-6 h-6 mx-auto text-primary" /><p className="mt-2 text-[11px] font-bold leading-tight">{label}</p></div>)}</div>
        {paid && (
          <div className="mt-5 rounded-2xl bg-surface border border-border p-4 flex items-center gap-3">
            <Crown className="shrink-0 w-6 h-6 text-primary" />
            <p className="text-[15px] font-semibold leading-snug">Ton plan : <b>{PLAN_NAME[plan]}</b>, jusqu'au {untilLabel(until)}. Si tu prolonges, la durée s'ajoute.</p>
          </div>
        )}

        <button onClick={() => nav("/code")} className="mt-5 inline-flex items-center gap-2 h-11 px-4 rounded-full border border-foreground/30 font-bold text-[14.5px] active:scale-95 transition-transform">
          <KeyRound className="w-[18px] h-[18px]" />J'ai un code
        </button>

        <div role="tablist" aria-label="Durée" className="mt-7 grid grid-cols-3 p-1 rounded-full bg-surface-2">
          {PERIODS.map((p) => (
            <button key={p.months} role="tab" aria-selected={months === p.months} onClick={() => setMonths(p.months)} className={`h-12 rounded-full font-extrabold text-[15px] transition-colors ${months === p.months ? "bg-foreground text-background" : "text-foreground/70"}`}>
              {p.label}
              {p.months > 1 && <span className="ml-1 text-[11px] font-black opacity-75">−{Math.round(DISCOUNT * 100)} %</span>}
            </button>
          ))}
        </div>

        <div className="mt-6 grid gap-4">
          {PLAN_CARDS.map((c) => {
            const mine = paid && plan === c.id;
            return (
              <motion.section key={c.id} layout className={`relative rounded-[28px] p-6 magi-plan-card bg-surface border ${c.id === "mage" ? "border-primary" : "border-border"}`}>
                {c.id === "mage" && artUrl("maki/couronne") && <img src={artUrl("maki/couronne")} alt="" draggable={false} className="absolute -top-14 right-5 w-24 h-auto pointer-events-none" />}
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display font-black text-[30px] leading-none tracking-[-1px]">{c.name}</h2>
                    <p className="mt-1.5 text-[14.5px] text-muted-foreground font-medium">{c.tagline}</p>
                  </div>
                  {c.badge && <span className="max-w-[110px] shrink-0 rounded-full bg-primary text-primary-foreground text-[11px] font-black px-3 py-1.5">{c.badge}</span>}
                </div>
                <p className="mt-5 flex items-baseline gap-2">
                  <span className="font-display font-black text-[40px] leading-none tracking-[-1.5px]">{money(priceFor(c.id, months))}</span>
                  <span className="text-[15px] font-semibold text-muted-foreground">{months === 1 ? "/ mois" : months === 3 ? "pour 3 mois" : "pour 1 an"}</span>
                </p>
                {months > 1 && <p className="mt-1 text-[13.5px] text-muted-foreground font-medium">Soit {money(perMonth(c.id, months))} par mois, payé en une fois.</p>}
                <ul className="mt-5 space-y-3">
                  {c.features.map((f) => (
                    <li key={f} className="flex gap-3 text-[15px] leading-snug"><Check className="shrink-0 w-5 h-5 mt-0.5 text-primary" strokeWidth={3} /><span>{f}</span></li>
                  ))}
                </ul>
                <button disabled={busy} onClick={() => (authed ? setPick(c.id) : nav("/auth"))} className={`${cta} mt-6`}>
                  {!authed ? "Me connecter pour continuer" : mine ? `Prolonger ${c.name}` : `Prendre ${c.name}`}
                </button>
              </motion.section>
            );
          })}
        </div>

        <p className="mt-6 rounded-2xl border border-border p-4 text-sm font-semibold">Les quotas se réinitialisent chaque jour à 00:00 UTC. Les épisodes déjà téléchargés se regardent toujours sans pub.</p>
        <p className="mt-6 text-[13px] leading-relaxed text-muted-foreground">Paiement unique pour la durée choisie. Pas de renouvellement automatique : l'abonnement s'arrête tout seul à la fin, sans rien à annuler. Les prix et les avantages peuvent évoluer.</p>
        <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">Gratuit : 10 téléchargements par jour, 5 épisodes par sélection, avec pubs, {LIMITS.free.sessions} écran à la fois, {LIMITS.free.requestsPerDay} demandes de titres par jour.</p>
      </div>

      {pick && (
        <div className="fixed inset-0 z-[70] flex items-end" role="dialog" aria-modal="true" aria-label="Comment payer">
          <button aria-label="Fermer" onClick={() => setPick(null)} className="absolute inset-0 bg-black/60" />
          <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="relative w-full rounded-t-[28px] bg-surface border-t border-border p-6" style={{ paddingBottom: "calc(env(safe-area-inset-bottom,0px) + 24px)" }}>
            <h2 className="font-display font-black text-[26px] leading-tight">{PLAN_NAME[pick]}, {periodLabel(months)} : {money(priceFor(pick, months))}</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">Comment veux-tu payer ?</p>
            <button disabled={busy} onClick={() => void checkout(pick)} className={`${cta} mt-5`}>
              {busy && <Loader2 className="w-5 h-5 animate-spin" />}Payer par Mobile Money
            </button>
            <button onClick={() => nav("/code")} className="mt-2 w-full h-12 font-bold">J'ai déjà un code</button>
          </motion.div>
        </div>
      )}
    </div>
  );
}
