/** Félicitations plein écran quand un plan s'active : code accepté, paiement confirmé ou prolongation. */
import { useMemo } from "react";
import { create } from "zustand";
import { AnimatePresence, motion } from "framer-motion";
import { PLAN_NAME, untilLabel, type PlanId } from "@/lib/entitlements";
import { PerkIcon } from "./art/PerkIcon";
import { useProfiles } from "./lib/profiles";
import { PLAN_CARDS } from "./lib/plans";
import { cta } from "./ui";

const useParty = create<{ plan: PlanId | null; until: string | null }>(() => ({ plan: null, until: null }));
export const celebrate = (plan: PlanId, until: string | null) => useParty.setState({ plan, until });

const TINTS = ["var(--primary)", "var(--foreground)", "var(--primary-dim)", "var(--highlight)"];

function Confetti() {
  const bits = useMemo(() => Array.from({ length: 54 }, (_, i) => {
    const angle = Math.random() * Math.PI * 2;
    const far = 120 + Math.random() * 190;
    return { x: Math.cos(angle) * far, y: Math.sin(angle) * far - 80, fall: 380 + Math.random() * 320, spin: Math.random() * 900 - 450, late: 0.35 + Math.random() * 0.25, w: 5 + Math.random() * 7, color: TINTS[i % TINTS.length], round: i % 4 === 0 };
  }), []);
  return (
    <div className="pointer-events-none absolute left-1/2 top-[30%]" aria-hidden="true">
      {bits.map((b, i) => (
        <motion.span key={i} className="absolute" style={{ width: b.w, height: b.round ? b.w : b.w * 2, borderRadius: b.round ? 99 : 2, background: b.color }}
          initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
          animate={{ x: [0, b.x, b.x * 1.15], y: [0, b.y, b.fall], scale: [0, 1, 0.9], opacity: [0, 1, 0], rotate: b.spin }}
          transition={{ duration: 3, delay: b.late, times: [0, 0.28, 1], ease: ["easeOut", "easeIn"] }} />
      ))}
    </div>
  );
}

export function Celebration() {
  const { plan, until } = useParty();
  const name = useProfiles((s) => s.current?.name);
  const card = PLAN_CARDS.find((c) => c.id === plan);
  return (
    <AnimatePresence>
      {plan && (
        <motion.div key="party" role="dialog" aria-modal="true" aria-label="Plan activé" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}
          className="fixed inset-0 z-[150] overflow-hidden bg-background flex flex-col px-6" style={{ paddingBottom: "calc(env(safe-area-inset-bottom,0px) + 24px)" }}>
          <motion.span className="absolute left-1/2 top-[30%] -ml-[60vmax] -mt-[60vmax] w-[120vmax] h-[120vmax] rounded-full" style={{ background: "radial-gradient(circle, color-mix(in srgb, var(--primary) 38%, transparent), transparent 58%)" }} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }} />
          <Confetti />
          <div className="relative flex-1 flex flex-col items-center justify-center text-center">
            <motion.svg viewBox="0 0 160 160" className="w-44 h-44" initial={{ scale: 0.4, rotate: -25 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 190, damping: 13, delay: 0.15 }} aria-hidden="true">
              <motion.circle cx="80" cy="80" r="72" fill="none" stroke="var(--primary)" strokeWidth="4" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, delay: 0.2 }} />
              <circle cx="80" cy="80" r="60" fill="var(--primary)" />
              <motion.path d="M46 66l18 14 16-30 16 30 18-14-7 42H53z" fill="var(--primary-foreground)" initial={{ y: 26, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 240, damping: 12, delay: 0.55 }} />
            </motion.svg>
            <motion.h1 initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.6 }} className="mt-8 font-display font-black text-[40px] leading-[1.02] tracking-[-1.5px]">Félicitations{name ? <>,<br />{name}</> : ""} !</motion.h1>
            <motion.p initial={{ y: 18, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.72 }} className="mt-3 text-[17px] font-semibold text-foreground/85">
              {plan === "free" ? "Ton code est accepté." : <>Ton plan <b className="text-primary">{PLAN_NAME[plan]}</b> est actif{until ? ` jusqu'au ${untilLabel(until)}` : ""}.</>}
            </motion.p>
            {card && (
              <div className="mt-8 grid grid-cols-3 gap-3 w-full max-w-sm">
                {card.features.slice(plan === "mage" ? 1 : 0, plan === "mage" ? 4 : 3).map((f, i) => (
                  <motion.div key={f.title} initial={{ y: 40, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.9 + i * 0.12 }} className="rounded-[20px] bg-surface/90 border border-border px-1 py-4 flex flex-col items-center gap-2.5">
                    <PerkIcon id={f.icon} size={30} /><span className="text-[11.5px] font-bold leading-tight">{f.title}</span>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
          {/* On recharge : les pubs déjà chargées disparaissent pour de bon. */}
          <motion.button initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 1.3 }} className={`${cta} relative`} onClick={() => window.location.replace("/")}>C'est parti</motion.button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
