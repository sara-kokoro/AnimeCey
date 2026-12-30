/** Pop-up affiché quand le plan bloque une action. Ouvert par announceLimit(...) depuis n'importe quel écran. */
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { LIMITS, PLAN_NAME, useEntitlements, type PlanId } from "@/lib/entitlements";
import { onLimit, type LimitKind } from "@/lib/limits";
import { useNavigate } from "@/lib/router";
import { PerkIcon, type PerkId } from "./art/PerkIcon";
import { DAILY_LIMIT } from "./lib/downloadRules";
import { useProfiles } from "./lib/profiles";
import { cta } from "./ui";

interface Copy { icon: PerkId; title: string; limit: (p: PlanId) => string; end: string; full?: (p: PlanId) => number; pro?: string; mage: string }

export const COPY: Record<LimitKind, Copy> = {
  downloads: { icon: "download", title: "Limite de téléchargements atteinte", limit: (p) => `est limité à ${DAILY_LIMIT[p]} téléchargements par jour`, end: "pour lever cette limite", full: (p) => DAILY_LIMIT[p], pro: "30 par jour", mage: "Illimité" },
  selection: { icon: "select", title: "Sélection limitée à 5 épisodes", limit: () => "est limité à 5 épisodes par sélection", end: "pour cocher une saison entière d'un coup", full: () => 5, pro: "Sans limite", mage: "Sans limite" },
  profiles: { icon: "profiles", title: "Nombre de profils atteint", limit: (p) => `est limité à ${LIMITS[p].profiles === 1 ? "un seul profil" : `${LIMITS[p].profiles} profils`}`, end: "pour que chacun ait le sien", pro: "2 profils", mage: "6 profils" },
  themes: { icon: "theme", title: "Un thème réservé au plan Mage", limit: () => "est limité au thème Sombre", end: "pour changer l'ambiance de l'app", mage: "Ivoire et Gris" },
  icons: { icon: "icons", title: "Des icônes à débloquer", limit: () => "est limité à l'icône d'origine", end: "pour choisir la vôtre", pro: "Toutes", mage: "Toutes" },
  requests: { icon: "request", title: "Limite de demandes atteinte", limit: (p) => `est limité à ${LIMITS[p].requestsPerDay} demandes de titres par jour`, end: "pour en demander davantage", full: (p) => LIMITS[p].requestsPerDay ?? 0, pro: "15 par jour", mage: "Illimité" },
};

/** Le compteur plein : autant de segments que la limite, qui s'allument un par un. */
function Meter({ n }: { n: number }) {
  return (
    <div className="mt-6 flex items-center gap-3">
      <div className="flex-1 flex gap-1" aria-hidden="true">{Array.from({ length: n }, (_, i) => <motion.span key={i} className="h-2.5 flex-1 rounded-full bg-primary origin-left" initial={{ scaleX: 0, opacity: 0.2 }} animate={{ scaleX: 1, opacity: 1 }} transition={{ delay: 0.2 + (i * 0.5) / n, duration: 0.25 }} />)}</div>
      <span className="font-display font-black text-[17px] tabular-nums">{n}/{n}</span>
    </div>
  );
}

export function Paywall() {
  const nav = useNavigate();
  const { plan } = useEntitlements();
  const [kind, setKind] = useState<LimitKind | null>(null);
  useEffect(() => { onLimit(setKind); return () => onLimit(null); }, []);
  useEffect(() => {
    if (!kind) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setKind(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [kind]);
  const close = () => setKind(null);
  const go = () => {
    close();
    // depuis « Qui regarde ? », on entre d'abord avec le premier profil pour voir la page des plans
    const p = useProfiles.getState();
    if (p.asking && p.list[0]) p.choose(p.list[0]);
    nav("/plans");
  };
  const c = kind && COPY[kind];
  const full = c?.full?.(plan);
  return (
    <AnimatePresence>
      {c && (
        <motion.div key={kind} className="fixed inset-0 z-[130] flex items-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
          <button aria-label="Fermer" onClick={close} className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
          <motion.section role="dialog" aria-modal="true" aria-labelledby="paywall-title" drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }} onDragEnd={(_, d) => { if (d.offset.y > 110 || d.velocity.y > 700) close(); }}
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}
            className="relative w-full max-h-[92dvh] overflow-y-auto rounded-t-[34px] border-t border-primary/40 px-6 pt-3" style={{ paddingBottom: "calc(env(safe-area-inset-bottom,0px) + 20px)", background: "radial-gradient(ellipse 90% 220px at 50% 0, color-mix(in srgb, var(--primary) 20%, var(--surface)), var(--surface))" }}>
            <span className="block mx-auto h-1.5 w-11 rounded-full bg-foreground/25" />
            <button onClick={close} aria-label="Fermer le message" className="absolute right-4 top-4 w-11 h-11 grid place-items-center rounded-full bg-background/50"><X className="w-5 h-5" /></button>
            <motion.div initial={{ scale: 0.5, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 14, delay: 0.12 }} className="mt-5 w-[76px] h-[76px] rounded-[26px] bg-background border border-primary/40 grid place-items-center"><PerkIcon id={c.icon} size={42} /></motion.div>
            <h2 id="paywall-title" className="mt-5 pr-6 font-display font-black text-[29px] leading-[1.08] tracking-[-.9px]">{c.title}</h2>
            <p className="mt-3 text-[16px] leading-relaxed text-foreground/85">
              Vous utilisez {plan === "free" ? "un plan gratuit" : `le plan ${PLAN_NAME[plan]}`}. Le plan {plan === "free" ? "gratuit" : PLAN_NAME[plan]} {c.limit(plan)}. Souscrivez à un plan supérieur {c.end}.
            </p>
            {full && full <= 30 && <Meter n={full} />}
            <div className="mt-6 grid grid-cols-2 gap-3">
              {([["pro", c.pro], ["mage", c.mage]] as const).filter(([id, v]) => v && id !== plan).map(([id, v], i) => (
                <motion.div key={id} initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.25 + i * 0.08 }} className={`rounded-[22px] bg-background/60 border p-4 ${id === "mage" ? "border-primary" : "border-border"}`}>
                  <p className="text-[13px] font-bold text-muted-foreground">{PLAN_NAME[id]}</p><p className="mt-1 font-display font-black text-[19px] leading-tight">{v}</p>
                </motion.div>
              ))}
            </div>
            <button onClick={go} className={`${cta} mt-6`}>Voir les plans</button>
            <button onClick={close} className="mt-1 w-full h-12 font-bold text-foreground/75">Plus tard</button>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
