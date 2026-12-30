import { useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { ChevronRight, Sparkles, Star, Play, Clock3 } from "lucide-react";
import { Link } from "@/lib/router";
import type { Anime } from "@/types";
import { art, kindOf } from "./lib/api";
import { Fox, Ghost, type BouhPose, type Eyes, type MakiPose } from "./art/Mascots";

export function Img({ src, alt = "", className = "", eager }: { src?: string | null; alt?: string; className?: string; eager?: boolean }) {
  const [bad, setBad] = useState(false);
  if (!src || bad)
    return <div className={`bg-gradient-to-br from-surface-2 to-surface grid place-items-center ${className}`} role={alt ? "img" : undefined} aria-label={alt || undefined}><Ghost size={54} eyes="sleep" animated={false} /></div>;
  return <img src={src} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" onError={() => setBad(true)} className={className} />;
}

export function Row({ title, to, children }: { title: string; to?: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <div className="px-5 flex items-end justify-between gap-3">
        <h2 className="min-w-0 flex items-center gap-2.5 font-display font-black text-[25px] leading-tight tracking-[-.6px]"><span className="w-1 h-7 rounded-full bg-primary shrink-0" /><Sparkles className="shrink-0 w-5 h-5 text-primary" />{title}</h2>
        {to && <Link to={to} aria-label={`Tout voir : ${title}`} className="w-10 h-10 -mr-2 grid place-items-center text-primary"><ChevronRight className="w-7 h-7" /></Link>}
      </div>
      <div className="mt-4 px-5 flex gap-4 overflow-x-auto no-scrollbar snap-x scroll-px-5 pb-1">{children}</div>
    </section>
  );
}

/** Grande carte paysage. */
export function WideCard({ anime, rank, progress, to, note }: { anime: Anime; rank?: number; progress?: number; to?: string; note?: string }) {
  return (
    <Link to={to ?? `/anime/${anime.id}`} className="shrink-0 snap-start w-[78vw] max-w-[330px] active:scale-[.97] transition-transform">
      <div className="relative aspect-video rounded-[22px] overflow-hidden bg-surface">
        <Img src={art(anime)} alt="" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/15 to-transparent" />
        {note?.startsWith("Nouveau") && <span className="absolute top-3 left-3 rounded-full bg-primary text-primary-foreground px-3 py-1 text-[10px] font-black uppercase">Nouveau</span>}
        {rank === undefined && progress === undefined && <span className="absolute right-3 bottom-3 w-10 h-10 rounded-full bg-primary text-primary-foreground grid place-items-center"><Play className="w-4 h-4 fill-current" /></span>}
        {rank !== undefined && <span className="absolute -bottom-3 left-3 font-display font-black text-[92px] leading-none text-foreground [text-shadow:0_4px_24px_rgba(0,0,0,.7)]">{rank}</span>}
        {progress !== undefined && <span className="absolute bottom-0 inset-x-0 h-1.5 bg-foreground/25"><span className="block h-full bg-primary" style={{ width: `${progress}%` }} /></span>}
      </div>
      <h3 className="mt-3 font-display font-extrabold text-[18px] leading-snug line-clamp-1">{anime.title}</h3>
      <p className="mt-0.5 text-[13.5px] text-muted-foreground font-medium">{note ?? [kindOf(anime), anime.year].filter(Boolean).join(", ")}</p>
    </Link>
  );
}

export function PosterCard({ anime }: { anime: Anime }) {
  return (
    <Link to={`/anime/${anime.id}`} className="shrink-0 snap-start w-[44vw] max-w-[190px] active:scale-[.97] transition-transform">
      <Img src={anime.poster_url} alt="" className="w-full aspect-[2/3] rounded-[20px] object-cover bg-surface" />
      <h3 className="mt-2.5 font-display font-extrabold text-[16px] leading-snug line-clamp-2">{anime.title}</h3>
      <p className="mt-0.5 text-[13px] text-muted-foreground font-medium">{kindOf(anime)}</p>
    </Link>
  );
}

export function RowSkeleton() {
  return (
    <div className="mt-10 px-5 flex gap-4 overflow-hidden" aria-label="Chargement">
      {[0, 1].map((i) => <div key={i} className="shrink-0 w-[78vw] max-w-[330px] aspect-video rounded-[22px] shimmer" />)}
    </div>
  );
}

export function Empty({ who = "fox", eyes = "sad", pose = "sit", ghostPose, title, text, children }: { who?: "fox" | "ghost"; eyes?: Eyes; pose?: MakiPose; ghostPose?: BouhPose; title: string; text: string; children?: ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center text-center px-8 py-10">
      {who === "fox" ? <Fox size={168} eyes={eyes} pose={pose} /> : <Ghost size={160} eyes={eyes} pose={ghostPose} />}
      <h2 className="mt-5 font-display font-black text-[26px] leading-tight tracking-[-.6px]">{title}</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground max-w-[300px]">{text}</p>
      {children && <div className="mt-6 w-full max-w-[320px]">{children}</div>}
    </motion.div>
  );
}
export const cta = "w-full min-h-14 px-6 rounded-2xl bg-primary text-primary-foreground font-extrabold text-[16px] flex items-center justify-center gap-2.5 active:scale-[.98] transition-transform disabled:opacity-40";

export function Switch({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="w-full flex items-center gap-4 py-4 text-left">
      <span className="flex-1 min-w-0"><span className="block font-bold text-[16px]">{label}</span>{hint && <span className="block mt-0.5 text-[13.5px] leading-snug text-muted-foreground">{hint}</span>}</span>
      <span className={`shrink-0 w-[54px] h-8 rounded-full p-1 transition-colors ${on ? "bg-primary" : "bg-border"}`}><motion.span layout transition={{ type: "spring", stiffness: 600, damping: 34 }} className={`block w-6 h-6 rounded-full bg-foreground ${on ? "ml-auto" : ""}`} /></span>
    </button>
  );
}
