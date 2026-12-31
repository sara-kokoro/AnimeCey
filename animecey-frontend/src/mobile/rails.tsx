/**
 * Les présentations de titres de l'app. Chaque partie de l'accueil et du catalogue a la sienne :
 * reprise, derniers épisodes, scène, classement, mosaïque, billets, pile à balayer, mur, arches, volets, liste.
 */
import { useState, type ReactNode } from "react";
import { AnimatePresence, motion, useMotionValue, useTransform } from "framer-motion";
import { ArrowRight, Play, RotateCcw, Star } from "lucide-react";
import { Link, useNavigate } from "@/lib/router";
import type { Anime } from "@/types";
import { art, kindOf, type Resume } from "./lib/api";
import { Img } from "./ui";

const spring = { type: "spring", stiffness: 180, damping: 23 } as const;
const press = "active:scale-[.97] transition-transform duration-200";
const strip = "mt-5 px-5 flex overflow-x-auto overflow-y-hidden no-scrollbar snap-x snap-mandatory scroll-px-5";
export const meta = (a: Anime) => [kindOf(a), a.year].filter(Boolean).join(" · ");

export function Section({ title, hint, to, children }: { title: string; hint?: string; to?: string; children: ReactNode }) {
  return (
    <motion.section initial={{ opacity: 0, y: 44 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "0px 0px -8% 0px" }} transition={spring} className="mt-14">
      <div className="px-5 flex items-end gap-3">
        <div className="flex-1 min-w-0"><h2 className="font-display font-black text-[27px] leading-[1.05] tracking-[-.9px]">{title}</h2>{hint && <p className="mt-1.5 text-[14px] font-medium text-muted-foreground">{hint}</p>}</div>
        {to && <Link to={to} aria-label={`Tout voir : ${title}`} className="shrink-0 w-11 h-11 rounded-full border border-border grid place-items-center active:scale-90 transition-transform"><ArrowRight className="w-5 h-5 text-primary" /></Link>}
      </div>
      {children}
    </motion.section>
  );
}
const Score = ({ a, className = "" }: { a: Anime; className?: string }) => a.score ? <span className={`inline-flex items-center gap-1 font-extrabold text-[13px] ${className}`}><Star className="w-3.5 h-3.5 fill-primary text-primary" />{a.score}</span> : null;

/** Reprendre : l'anneau montre où on s'est arrêté. */
export function ResumeRail({ items }: { items: Resume[] }) {
  return (
    <div className={`${strip} gap-3`}>
      {items.map((r) => {
        const done = r.episode.duration ? Math.min(1, r.progress_seconds / r.episode.duration) : 0.05;
        const left = r.episode.duration ? Math.max(1, Math.round((r.episode.duration - r.progress_seconds) / 60)) : null;
        return (
          <Link key={r.id} to={`/watch/${r.episode.id}`} className={`relative snap-start shrink-0 w-[84vw] max-w-[360px] h-[112px] rounded-[28px] overflow-hidden bg-surface border border-border flex items-center ${press}`}>
            <Img src={r.episode.thumbnail_url || art(r.anime)} className="absolute inset-y-0 left-0 w-[58%] h-full object-cover" />
            <span className="absolute inset-y-0 left-0 w-[59%] bg-linear-to-l from-surface via-surface/50 to-transparent" />
            <span className="relative ml-[44%] flex-1 min-w-0"><span className="font-display font-black text-[17px] leading-tight line-clamp-2">{r.anime.title}</span><span className="block mt-1 text-[13px] font-semibold text-muted-foreground">Ép. {r.episode.episode_number}{left ? ` · ${left} min` : ""}</span></span>
            <span className="relative shrink-0 w-14 h-14 mx-3 grid place-items-center"><svg viewBox="0 0 56 56" className="absolute inset-0 -rotate-90" aria-hidden="true"><circle cx="28" cy="28" r="25" fill="none" stroke="var(--border)" strokeWidth="4" /><motion.circle cx="28" cy="28" r="25" fill="none" stroke="var(--primary)" strokeWidth="4" strokeLinecap="round" initial={{ pathLength: 0 }} whileInView={{ pathLength: done }} viewport={{ once: true }} transition={{ duration: 0.9, ease: "easeOut" }} /></svg><Play className="w-5 h-5 fill-current ml-0.5" /></span>
          </Link>
        );
      })}
    </div>
  );
}

export interface FreshItem { id: number; to: string; img: string | null; title: string; episode: number; note: string }
/** Derniers épisodes : colonnes de trois lignes, grand numéro à droite. */
export function FreshRail({ items }: { items: FreshItem[] }) {
  return (
    <div className="mt-5 px-5 grid grid-rows-3 grid-flow-col auto-cols-[86%] gap-x-4 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-px-5">
      {items.map((e) => (
        <Link key={e.id} to={e.to} className={`snap-start grid grid-cols-[76px_minmax(0,1fr)_auto] items-center gap-4 py-2.5 border-b border-border ${press}`}>
          <Img src={e.img} className="w-[76px] h-[76px] rounded-[20px] object-cover object-top" />
          <span className="min-w-0"><span className="font-display font-extrabold text-[17px] leading-tight line-clamp-2">{e.title}</span><span className="block mt-1 text-[13px] font-medium text-muted-foreground truncate">{e.note}</span></span>
          <span className="font-display font-black text-[34px] tracking-[-2px] text-primary tabular-nums">{e.episode}</span>
        </Link>
      ))}
    </div>
  );
}

/** Scène : de grandes cartes, celle du centre s'avance. */
export function StageRail({ items }: { items: Anime[] }) {
  return (
    <div className="mt-5 px-[9vw] flex overflow-x-auto no-scrollbar snap-x snap-mandatory">
      {items.map((a) => (
        <Link key={a.id} to={`/anime/${a.id}`} className="magi-stage-card snap-center shrink-0 w-[82vw] max-w-[420px] px-1.5">
          <span className="block relative aspect-[4/5] rounded-[34px] overflow-hidden bg-surface">
            <Img src={a.poster_url || art(a)} className="absolute inset-0 w-full h-full object-cover" />
            <span className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-background via-background/70 to-transparent" />
            <span className="absolute inset-x-6 bottom-6 flex items-end gap-4"><span className="flex-1 min-w-0"><span className="font-display font-black text-[30px] leading-[1.02] tracking-[-1.1px] line-clamp-2">{a.title}</span><span className="mt-2 flex items-center gap-3 text-[14px] font-semibold text-foreground/85"><Score a={a} />{meta(a)}</span></span><span className="shrink-0 w-14 h-14 rounded-full bg-primary text-primary-foreground grid place-items-center"><Play className="w-6 h-6 fill-current ml-0.5" /></span></span>
          </span>
        </Link>
      ))}
    </div>
  );
}

/** Classement : le chiffre géant passe derrière l'affiche. */
export function RankRail({ items }: { items: Anime[] }) {
  return (
    <div className={`${strip} gap-1 pb-2`}>
      {items.map((a, i) => (
        <Link key={a.id} to={`/anime/${a.id}`} aria-label={`Numéro ${i + 1} : ${a.title}`} className={`relative snap-start shrink-0 h-[212px] ${i === 9 ? "w-[236px]" : "w-[194px]"} ${press}`}>
          <span aria-hidden="true" className={`absolute left-0 -bottom-3 font-display font-black text-[180px] leading-none ${i === 9 ? "tracking-[-26px]" : ""} ${i ? "magi-hollow" : "text-primary"}`}>{i + 1}</span>
          <Img src={a.poster_url} className="absolute right-0 top-0 h-full w-[136px] rounded-[22px] object-cover bg-surface" />
        </Link>
      ))}
    </div>
  );
}

const Tile = ({ a, className = "", big }: { a: Anime; className?: string; big?: boolean }) => (
  <Link to={`/anime/${a.id}`} aria-label={a.title} className={`relative block overflow-hidden bg-surface ${big ? "rounded-[30px]" : "rounded-[20px]"} ${press} ${className}`}>
    <Img src={a.poster_url} className="absolute inset-0 w-full h-full object-cover" />
    {big && <><span className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-background/95 to-transparent" /><span className="absolute inset-x-4 bottom-4 font-display font-black text-[21px] leading-tight line-clamp-2">{a.title}</span></>}
  </Link>
);
/** Mosaïque : une grande affiche, quatre petites, le côté alterne à chaque page. */
export function MosaicRail({ items }: { items: Anime[] }) {
  const pages = Array.from({ length: Math.ceil(items.length / 5) }, (_, i) => items.slice(i * 5, i * 5 + 5)).filter((p, i) => i === 0 || p.length === 5);
  return (
    <div className={`${strip} gap-3`}>
      {pages.map((p, i) => (
        <div key={p[0].id} className="snap-start shrink-0 w-[calc(100vw-40px)] max-w-[480px] aspect-[8/7] grid grid-cols-4 grid-rows-2 gap-2.5 grid-flow-dense">
          {p.map((a, k) => <Tile key={a.id} a={a} big={!k} className={k ? "" : `col-span-2 row-span-2 ${i % 2 ? "col-start-3" : ""}`} />)}
        </div>
      ))}
    </div>
  );
}

/** Billet de cinéma : l'image du film, une souche détachable avec l'année et la note. */
export function Ticket({ a, className = "" }: { a: Anime; className?: string }) {
  return (
    <Link to={`/anime/${a.id}`} className={`magi-stub block relative h-[150px] bg-surface-2 ${press} ${className}`}>
      <Img src={art(a)} className="absolute inset-y-0 left-0 w-[calc(100%-84px)] h-full object-cover" />
      <span className="absolute inset-y-0 left-0 right-[84px] bg-linear-to-t from-background/90 via-background/15 to-transparent" />
      <span className="absolute left-5 right-[100px] bottom-4 font-display font-black text-[20px] leading-tight line-clamp-2">{a.title}</span>
      <span className="absolute inset-y-4 right-[83px] border-l-2 border-dashed border-foreground/30" />
      <span className="absolute inset-y-0 right-0 w-[84px] flex flex-col items-center justify-center gap-2"><span className="font-display font-black text-[20px]">{a.year || ""}</span><Score a={a} className="text-[15px]" /><Play className="w-4 h-4 mt-1 fill-primary text-primary" /></span>
    </Link>
  );
}
export const TicketRail = ({ items }: { items: Anime[] }) => <div className={`${strip} gap-3`}>{items.map((a) => <Ticket key={a.id} a={a} className="snap-start shrink-0 w-[88vw] max-w-[400px]" />)}</div>;

/** Pile : on balaie la carte du dessus pour découvrir la suivante. Un appui ouvre la fiche. */
export function DeckRail({ items }: { items: Anime[] }) {
  const nav = useNavigate();
  const [n, setN] = useState(0);
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 220], [-13, 13]);
  const [out, setOut] = useState(-1);
  const top = items[n % items.length];
  const next = (dir: number) => { setOut(dir); x.set(0); setN((v) => v + 1); };
  const behind = [2, 1].map((k) => items[(n + k) % items.length]).filter((a) => a && a.id !== top.id);
  return (
    <div className="mt-5 px-5">
      <div className="relative h-[250px] mb-8">
        {behind.map((a, i) => { const k = behind.length - i; return <motion.div key={a.id} animate={{ y: k * 15, scale: 1 - k * 0.07, opacity: 1 - k * 0.3 }} initial={false} transition={spring} className="absolute inset-0 rounded-[32px] overflow-hidden bg-surface"><Img src={art(a)} className="w-full h-full object-cover" /></motion.div>; })}
        <AnimatePresence custom={out}>
          <motion.button key={`${n}-${top.id}`} aria-label={`${top.title}. Ouvrir la fiche`} style={{ x, rotate }} drag="x" dragSnapToOrigin dragElastic={0.7} dragConstraints={{ left: 0, right: 0 }}
            onDragEnd={(_, d) => { if (Math.abs(d.offset.x) > 80 || Math.abs(d.velocity.x) > 500) next(d.offset.x < 0 ? -1 : 1); }} onTap={() => { if (Math.abs(x.get()) < 6) nav(`/anime/${top.id}`); }}
            variants={{ out: (dir: number) => ({ x: dir * 460, rotate: dir * 18, opacity: 0, transition: { duration: 0.32 } }), in: { opacity: 1, scale: 1 } }} initial={{ opacity: 0.6, scale: 0.95 }} animate="in" exit="out"
            className="absolute inset-0 rounded-[32px] overflow-hidden bg-surface text-left shadow-card touch-pan-y">
            <Img src={art(top)} className="w-full h-full object-cover pointer-events-none" />
            <span className="absolute inset-0 bg-linear-to-t from-background via-background/20 to-transparent" />
            <span className="absolute inset-x-6 bottom-5"><span className="font-display font-black text-[28px] leading-[1.04] tracking-[-1px] line-clamp-2">{top.title}</span><span className="mt-1.5 block text-[14px] font-semibold text-foreground/80">{[meta(top), top.seasons_count > 1 ? `${top.seasons_count} saisons` : ""].filter(Boolean).join(" · ")}</span></span>
          </motion.button>
        </AnimatePresence>
      </div>
      <button onClick={() => next(-1)} className="w-full h-12 rounded-full border border-border font-extrabold flex items-center justify-center gap-2 active:scale-[.98] transition-transform"><RotateCcw className="w-4 h-4 text-primary" />Une autre</button>
    </div>
  );
}

/** Mur : deux rangées décalées de petites affiches. */
export function WallRail({ items }: { items: Anime[] }) {
  const half = Math.ceil(items.length / 2);
  const rows = items.length > 5 ? [items.slice(0, half), items.slice(half)] : [items];
  return (
    <div className="mt-5 px-5 overflow-x-auto no-scrollbar"><div className="w-max space-y-3">
      {rows.map((row, i) => <div key={i} className={`flex gap-3 ${i ? "ml-14" : ""}`}>{row.map((a) => <Tile key={a.id} a={a} className="w-[106px] h-[154px]" />)}</div>)}
    </div></div>
  );
}

/** Arches : affiches en forme de porte, titre dessous. */
export function Arch({ a, className = "" }: { a: Anime; className?: string }) {
  return (
    <Link to={`/anime/${a.id}`} className={`block ${press} ${className}`}>
      <Img src={a.poster_url} className="w-full aspect-[3/4] rounded-t-full rounded-b-[24px] object-cover bg-surface" />
      <span className="mt-3 text-center font-display font-extrabold text-[15.5px] leading-tight line-clamp-2">{a.title}</span>
    </Link>
  );
}
export const ArchRail = ({ items }: { items: Anime[] }) => <div className={`${strip} gap-4`}>{items.map((a) => <Arch key={a.id} a={a} className="snap-start shrink-0 w-[142px]" />)}</div>;

/** Volets : on touche une tranche, elle s'ouvre. Un second appui ouvre la fiche. */
export function PanelRail({ items }: { items: Anime[] }) {
  const nav = useNavigate();
  const five = items.slice(0, 5);
  const [on, setOn] = useState(0);
  return (
    <div className="mt-5 px-5 flex gap-2 h-[330px]">
      {five.map((a, i) => (
        <motion.button key={a.id} aria-label={on === i ? `${a.title}. Ouvrir la fiche` : a.title} aria-expanded={on === i} onClick={() => (on === i ? nav(`/anime/${a.id}`) : setOn(i))} initial={false} animate={{ flexGrow: on === i ? 6 : 1 }} transition={{ type: "spring", stiffness: 210, damping: 27 }} className="relative basis-0 min-w-0 rounded-[24px] overflow-hidden bg-surface">
          <Img src={a.poster_url} className="absolute inset-0 w-full h-full object-cover" />
          <motion.span initial={false} animate={{ opacity: on === i ? 1 : 0 }} className="absolute inset-0 bg-linear-to-t from-background via-background/10 to-transparent" />
          <motion.span initial={false} animate={{ opacity: on === i ? 1 : 0, y: on === i ? 0 : 18 }} transition={{ delay: on === i ? 0.14 : 0 }} className="absolute left-5 bottom-5 w-[190px] text-left"><span className="font-display font-black text-[23px] leading-[1.05] tracking-[-.6px] line-clamp-3">{a.title}</span><span className="block mt-1.5 text-[13.5px] font-semibold text-foreground/85">{meta(a)}</span></motion.span>
        </motion.button>
      ))}
    </div>
  );
}

/** Liste numérotée, dépliable. */
export function ChartList({ items }: { items: Anime[] }) {
  const [all, setAll] = useState(false);
  return (
    <div className="mt-4 px-5">
      <ol>
        {items.slice(0, all ? 10 : 5).map((a, i) => (
          <motion.li key={a.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: (i % 5) * 0.05 }} className="border-b border-border last:border-0">
            <Link to={`/anime/${a.id}`} className={`grid grid-cols-[42px_56px_minmax(0,1fr)_auto] items-center gap-3 py-3 ${press}`}>
              <span className={`font-display font-black text-[28px] tracking-[-1.5px] tabular-nums ${i < 3 ? "text-primary" : "text-muted-foreground"}`}>{i + 1}</span>
              <Img src={a.poster_url} className="w-14 h-[74px] rounded-[14px] object-cover" />
              <span className="min-w-0"><span className="font-display font-extrabold text-[17px] leading-tight line-clamp-2">{a.title}</span><span className="block mt-1 text-[13px] font-medium text-muted-foreground">{meta(a)}</span></span>
              <Score a={a} />
            </Link>
          </motion.li>
        ))}
      </ol>
      {items.length > 5 && !all && <button onClick={() => setAll(true)} className="mt-3 w-full h-12 rounded-full border border-border font-extrabold">Voir le top 10 entier</button>}
    </div>
  );
}

/** Étagère de séries : la tranche des saisons dépasse derrière l'image. */
export function Shelf({ a, className = "" }: { a: Anime; className?: string }) {
  return (
    <Link to={`/anime/${a.id}`} className={`block ${press} ${className}`}>
      <span className="block relative pt-3">
        <span className="absolute top-0 inset-x-6 h-8 rounded-t-[16px] bg-surface-2" /><span className="absolute top-1.5 inset-x-3 h-8 rounded-t-[18px] bg-border" />
        <Img src={art(a)} className="relative w-full aspect-[4/3] rounded-[22px] object-cover bg-surface" />
      </span>
      <span className="mt-2.5 font-display font-extrabold text-[16px] leading-tight line-clamp-2">{a.title}</span>
      <span className="mt-1 block text-[13px] font-medium text-muted-foreground">{a.seasons_count > 1 ? `${a.seasons_count} saisons` : a.episodes_count ? `${a.episodes_count} épisode${a.episodes_count > 1 ? "s" : ""}` : a.year}</span>
    </Link>
  );
}
export const ShelfRail = ({ items }: { items: Anime[] }) => <div className={`${strip} gap-4`}>{items.map((a) => <Shelf key={a.id} a={a} className="snap-start shrink-0 w-[58vw] max-w-[250px]" />)}</div>;

/** Portails : ruban paysage illuminé ; aucune affiche portrait dans cette collection. */
export function PortalRail({ items }: { items: Anime[] }) {
  return <div className={`${strip} gap-4 pb-5`}>{items.map((a, i) => <motion.div key={a.id} initial={{ opacity: 0, y: 25 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ ...spring, delay: Math.min(i, 4) * .05 }} className="snap-start shrink-0 w-[84vw] max-w-[460px]">
    <Link to={`/anime/${a.id}`} className="relative block aspect-video overflow-hidden rounded-[28px] border border-primary/40 shadow-[0_10px_35px_var(--background)] active:scale-[.98] transition-transform">
      <Img src={art(a)} className="absolute inset-0 w-full h-full object-cover" />
      <span className="absolute inset-0 bg-linear-to-t from-background via-background/15 to-transparent" />
      <svg viewBox="0 0 400 225" className="absolute inset-0 w-full h-full text-primary pointer-events-none" fill="none" aria-hidden="true"><path d="M14 58V30Q14 14 30 14H70M330 211H370Q386 211 386 195V165" stroke="currentColor" strokeWidth="2" /><path d="M352 30l4 9 9 4-9 4-4 9-4-9-9-4 9-4z" fill="currentColor" /></svg>
      <span className="absolute left-5 bottom-5 right-5"><span className="text-[11px] font-black uppercase tracking-[2px] text-primary">Un nouveau portail</span><span className="block mt-1 font-display font-black text-[23px] leading-tight line-clamp-2">{a.title}</span></span>
    </Link></motion.div>)}</div>;
}
/** Constellation : prochaine série présentée comme une invitation de cinéma. */
export function ConstellationRail({ items }: { items: Anime[] }) {
  return <div className={`${strip} gap-4 pb-4`}>{items.map((a, i) => <Link key={a.id} to={`/anime/${a.id}`} className="snap-start shrink-0 w-[86vw] max-w-[460px]">
    <div className="relative aspect-video rounded-[28px] overflow-hidden border border-border"><Img src={art(a)} className="w-full h-full object-cover" /><span className="absolute inset-0 bg-linear-to-t from-background/80 to-transparent" /><span className="absolute top-4 left-4 rounded-full bg-background/70 px-3 py-2 text-primary font-black text-sm">✦ {String(i + 1).padStart(2, "0")}</span><span className="absolute bottom-4 right-4 h-12 w-12 rounded-full bg-primary grid place-items-center"><Play className="w-5 h-5 fill-primary-foreground text-primary-foreground" /></span></div>
    <h3 className="mt-3 font-display font-black text-[24px] leading-tight line-clamp-2">{a.title}</h3><p className="mt-1 text-[14px] font-medium text-muted-foreground">{meta(a)} · Ton prochain univers</p>
  </Link>)}</div>;
}
