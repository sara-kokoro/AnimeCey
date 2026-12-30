/** Les plans. La bannière du haut ne bouge jamais : seuls les cadres des plans défilent en dessous. */
import { useRef } from "react";
import { motion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { ArrowRight, KeyRound } from "lucide-react";
import { PLAN_NAME, untilLabel, useEntitlements } from "@/lib/entitlements";
import { useNavigate, useSearchParams } from "@/lib/router";
import { Navbar } from "../AppBar";
import { PerkIcon } from "../art/PerkIcon";
import fond from "../img/paywall/fond.jpg";
import { DISCOUNT, PERIODS, PLAN_CARDS, money, perMonth, priceLabel, type PlanCard } from "../lib/plans";
import { useQueryText } from "../lib/query";
import { cta } from "../ui";

function Card({ card, months, mine, scroll, onPick }: { card: PlanCard; months: number; mine: boolean; scroll: MotionValue<number>; onPick: () => void }) {
  const ref = useRef<HTMLElement>(null);
  // En passant sous la bannière, le cadre recule doucement au lieu d'être coupé net.
  const depth = useTransform(scroll, (y) => {
    const el = ref.current;
    return el ? Math.min(1, Math.max(0, (y - el.offsetTop) / el.offsetHeight)) : 0;
  });
  const scale = useTransform(depth, [0, 1], [1, 0.9]);
  const opacity = useTransform(depth, [0, 0.7, 1], [1, 0.9, 0.3]);
  const top = card.id === "mage";
  return (
    <motion.section ref={ref} style={{ scale, opacity, transformOrigin: "50% 100%" }} aria-label={`Plan ${card.name}`}>
      <motion.div initial={{ y: 90, opacity: 0 }} whileInView={{ y: 0, opacity: 1 }} viewport={{ once: true, amount: 0.1 }} transition={{ type: "spring", stiffness: 150, damping: 21, delay: top ? 0.05 : 0.12 }}
        className={`rounded-[32px] border p-6 magi-plan-card ${top ? "border-primary" : "border-border"}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><h2 className="font-display font-black text-[36px] leading-none tracking-[-1.2px]">{card.name}</h2><p className="mt-2 text-[15px] text-muted-foreground font-medium">{card.tagline}</p></div>
          {mine ? <span className="shrink-0 rounded-full border border-primary text-primary text-[12px] font-black px-3 py-1.5">Ton plan</span> : card.badge && <span className="shrink-0 max-w-[110px] text-center rounded-full bg-primary text-primary-foreground text-[12px] font-black px-3 py-1.5 leading-tight">{card.badge}</span>}
        </div>
        <motion.div key={months} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
          <p className="mt-6 flex items-baseline gap-2"><span className="font-display font-black text-[46px] leading-none tracking-[-2px]">{priceLabel(card.id, months, "XOF")}</span><span className="text-[15px] font-semibold text-muted-foreground">{months === 1 ? "par mois" : months === 3 ? "pour 3 mois" : "pour 1 an"}</span></p>
          <p className="mt-3 flex gap-2 text-[15px] font-extrabold"><span className="rounded-full bg-surface-2 px-3.5 py-1.5">{priceLabel(card.id, months, "EUR")}</span><span className="rounded-full bg-surface-2 px-3.5 py-1.5">{priceLabel(card.id, months, "USD")}</span></p>
          {months > 1 && <p className="mt-3 text-[14px] text-muted-foreground font-medium">Soit {money(perMonth(card.id, months))} par mois, payé en une fois.</p>}
        </motion.div>
        <button onClick={onPick} className={`${cta} mt-6 ${top ? "" : "!bg-foreground !text-background"}`}>{mine ? `Prolonger ${card.name}` : `Choisir ${card.name}`}<ArrowRight className="w-5 h-5" /></button>
        <ul className="mt-7 space-y-5">
          {card.features.map((f, i) => (
            <motion.li key={f.title} initial={{ opacity: 0, x: 24 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, amount: 0.4 }} transition={{ delay: Math.min(i, 4) * 0.05, duration: 0.35 }} className="flex gap-4">
              <span className="shrink-0 w-12 h-12 rounded-[16px] bg-background border border-border grid place-items-center"><PerkIcon id={f.icon} /></span>
              <span className="min-w-0 pt-0.5"><span className="block font-extrabold text-[16.5px] leading-snug">{f.title}</span><span className="block mt-0.5 text-[14px] leading-snug text-muted-foreground">{f.text}</span></span>
            </motion.li>
          ))}
        </ul>
        {card.note && <p className="mt-6 text-[13px] leading-relaxed text-muted-foreground">{card.note}</p>}
      </motion.div>
    </motion.section>
  );
}

export default function AppPlans() {
  const nav = useNavigate();
  const { plan, until, paid } = useEntitlements();
  const [, setParams] = useSearchParams();
  const text = useQueryText();
  const months = PERIODS.find((p) => p.months === Number(text("months")))?.months ?? 1;
  const box = useRef<HTMLDivElement>(null);
  const { scrollY } = useScroll({ container: box });

  return (
    <div className="fixed inset-0 bg-background flex flex-col overflow-hidden">
      <Navbar />
      <header className="relative shrink-0 h-[262px] overflow-hidden">
        <motion.img src={fond} alt="" initial={{ scale: 1.25 }} animate={{ scale: 1.08 }} transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1] }} className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-linear-to-t from-background via-background/70 to-background/20" />
        <div className="absolute inset-x-5 bottom-[76px]">
          <h1 className="font-display font-black text-[34px] leading-[1.02] tracking-[-1.3px]">Moins de limites.<br /><span className="text-primary">Plus de magie.</span></h1>
          {paid && <p className="mt-2 text-[14px] font-semibold text-foreground/85">Plan {PLAN_NAME[plan]} jusqu'au {untilLabel(until)}. Une prolongation s'ajoute.</p>}
        </div>
        <div role="tablist" aria-label="Durée" className="absolute inset-x-5 bottom-3 grid grid-cols-3 p-1 rounded-full bg-surface-2">
          {PERIODS.map((p) => (
            <button key={p.months} role="tab" aria-selected={months === p.months} onClick={() => setParams({ months: String(p.months) }, { replace: true })} className={`relative h-11 rounded-full font-extrabold text-[14.5px] transition-colors duration-200 ${months === p.months ? "text-background" : "text-foreground/75"}`}>
              {months === p.months && <motion.span layoutId="period" transition={{ type: "spring", stiffness: 420, damping: 34 }} className="absolute inset-0 rounded-full bg-foreground" />}
              <span className="relative">{p.label}{p.months > 1 && <span className="ml-1 text-[11.500px] font-black opacity-75">−{Math.round(DISCOUNT * 100)} %</span>}</span>
            </button>
          ))}
        </div>
      </header>
      <div ref={box} className="relative flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pt-3" style={{ paddingBottom: "calc(env(safe-area-inset-bottom,0px) + 32px)" }}>
        <div className="space-y-5">
          {PLAN_CARDS.map((c) => <Card key={c.id} card={c} months={months} mine={paid && plan === c.id} scroll={scrollY} onPick={() => nav(`/paiement?plan=${c.id}&months=${months}`)} />)}
        </div>
        <button onClick={() => nav("/code")} className="mt-6 w-full h-14 rounded-2xl border border-foreground/30 font-extrabold flex items-center justify-center gap-2.5 active:scale-[.98] transition-transform"><KeyRound className="w-5 h-5 text-primary" />J'ai un code</button>
        <p className="mt-5 px-2 text-[13px] leading-relaxed text-muted-foreground">Paiement unique pour la durée choisie : rien n'est prélevé ensuite, le plan s'arrête tout seul.</p>
      </div>
    </div>
  );
}
