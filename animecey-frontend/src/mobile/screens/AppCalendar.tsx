import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "@/lib/router";
import { fetchCalendar } from "@/api/calendar";
import { Navbar } from "../AppBar";
import { fetchReleases } from "../lib/api";
import { Empty, Img } from "../ui";

type Kind = "tout" | "anime" | "film" | "serie";
interface Item { key: string; kind: Exclude<Kind, "tout">; day: string; time: string | null; at: number; title: string; note: string; poster: string | null; animeId: number | null; langs: string[] }
const DAY = "yyyy-MM-dd";
const TABS: { id: Kind; label: string }[] = [{ id: "tout", label: "Tout" }, { id: "anime", label: "Animés" }, { id: "film", label: "Films" }, { id: "serie", label: "Séries" }];
const WORD = { anime: "Animé", film: "Film", serie: "Série" };

function monday(week: number) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + week * 7);
  return d;
}

export default function AppCalendar() {
  const [week, setWeek] = useState(0);
  const [kind, setKind] = useState<Kind>("tout");
  const [pick, setPick] = useState<string | null>(null);
  const animes = useQuery({ queryKey: ["calendar", week], queryFn: () => fetchCalendar(week), staleTime: 300_000 });
  const others = useQuery({ queryKey: ["releases", week], queryFn: () => fetchReleases(week), staleTime: 300_000 });

  const items = useMemo(() => {
    const m = new Map<string, Item>();
    for (const e of animes.data?.entries ?? []) {
      const at = new Date(e.release_at);
      const key = `a${e.title}|${e.season}|${e.episode}|${format(at, DAY)}`;
      const old = m.get(key);
      if (old) { if (!old.langs.includes(e.language)) old.langs.push(e.language); continue; }
      m.set(key, { key, kind: "anime", day: format(at, DAY), time: format(at, "HH:mm"), at: at.getTime(), title: e.title, note: `${e.season}, épisode ${e.episode}`, poster: e.poster_url, animeId: e.anime_id, langs: [e.language] });
    }
    for (const r of others.data?.entries ?? []) {
      const note = r.media === "film" ? "Sortie du film" : r.kind === "premiere" ? "Premier épisode" : `Saison ${r.season}, épisode ${r.episode}`;
      m.set(`r${r.id}`, { key: `r${r.id}`, kind: r.media, day: r.release_date, time: null, at: new Date(`${r.release_date}T12:00`).getTime(), title: r.title, note, poster: r.poster_url, animeId: r.anime_id, langs: [] });
    }
    return [...m.values()].filter((i) => kind === "tout" || i.kind === kind).sort((a, b) => a.at - b.at);
  }, [animes.data, others.data, kind]);

  const start = monday(week);
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d; });
  const today = format(new Date(), DAY);
  const keys = days.map((d) => format(d, DAY));
  const sel = pick && keys.includes(pick) ? pick : keys.includes(today) ? today : keys[0];
  const list = items.filter((i) => i.day === sel);
  const go = (n: number) => { setWeek((w) => Math.max(-4, Math.min(4, w + n))); setPick(null); };
  const loading = animes.isLoading && others.isLoading;
  const dead = animes.isError && others.isError;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pb-36" style={{ paddingTop: "calc(env(safe-area-inset-top,0px) + 80px)" }}>
        <div className="px-5 flex items-end justify-between">
          <h1 className="font-display font-black text-[42px] leading-[.95] tracking-[-1.6px]">Ça sort<br />quand ?</h1>
          <div className="flex gap-2"><button onClick={() => go(-1)} disabled={week <= -4} aria-label="Semaine précédente" className="w-12 h-12 rounded-full border border-border grid place-items-center disabled:opacity-30"><ChevronLeft /></button><button onClick={() => go(1)} disabled={week >= 4} aria-label="Semaine suivante" className="w-12 h-12 rounded-full border border-border grid place-items-center disabled:opacity-30"><ChevronRight /></button></div>
        </div>
        <div className="mt-6 px-5 flex gap-2 overflow-x-auto no-scrollbar">{TABS.map((t) => <button key={t.id} aria-pressed={kind === t.id} onClick={() => setKind(t.id)} className={`shrink-0 h-11 px-5 rounded-full font-extrabold text-[15px] ${kind === t.id ? "bg-foreground text-background" : "border border-border"}`}>{t.label}</button>)}</div>
        <div className="mt-5 px-3 grid grid-cols-7 gap-1">
          {days.map((d, i) => {
            const on = keys[i] === sel;
            const n = items.filter((x) => x.day === keys[i]).length;
            return (
              <button key={keys[i]} onClick={() => setPick(keys[i])} aria-pressed={on} aria-label={`${format(d, "EEEE d MMMM", { locale: fr })}, ${n} sorties`} className="relative h-[78px] rounded-[20px] flex flex-col items-center justify-center gap-1">
                {on && <motion.span layoutId="day" transition={{ type: "spring", stiffness: 420, damping: 34 }} className="absolute inset-0 rounded-[20px] bg-primary" />}
                <span className={`relative text-[13px] font-bold ${on ? "text-primary-foreground" : keys[i] === today ? "text-primary" : "text-muted-foreground"}`}>{format(d, "EEE", { locale: fr }).replace(".", "")}</span>
                <span className={`relative font-display font-black text-[23px] leading-none ${on ? "text-primary-foreground" : ""}`}>{format(d, "d")}</span>
                <span className={`relative w-1.5 h-1.5 rounded-full ${n ? (on ? "bg-primary-foreground" : "bg-primary") : ""}`} />
              </button>
            );
          })}
        </div>
        <h2 className="mt-7 px-5 font-display font-black text-[23px] first-letter:uppercase">{format(days[keys.indexOf(sel)], "EEEE d MMMM", { locale: fr })}</h2>
        {loading ? <div className="mt-4 px-5 space-y-4">{[0, 1, 2].map((i) => <div key={i} className="h-36 rounded-[24px] shimmer" />)}</div> : dead ? (
          <Empty who="ghost" eyes="sad" title="J'ai perdu le calendrier." text="Il était là il y a une minute. Vérifie ton réseau."><button onClick={() => { void animes.refetch(); void others.refetch(); }} className="w-full h-14 rounded-2xl bg-primary text-primary-foreground font-extrabold">Réessayer</button></Empty>
        ) : !list.length ? (
          <Empty eyes="sleep" title="Jour de repos." text="Rien d'annoncé ce jour-là. Parfait pour finir ce que tu as commencé." />
        ) : (
          <ul className="mt-4 px-5 space-y-4"><AnimatePresence mode="popLayout">
            {list.map((e, i) => {
              const inner = <>
                <Img src={e.poster} className="w-[104px] self-stretch min-h-[150px] object-cover shrink-0" />
                <div className="flex-1 min-w-0 py-4 pr-4 flex flex-col">
                  <p className="font-display font-black text-[25px] leading-none text-primary">{e.time ?? "Dans la journée"}</p>
                  <h3 className="mt-2.5 font-display font-extrabold text-[19px] leading-snug line-clamp-2">{e.title}</h3>
                  <p className="mt-1 text-[14px] text-muted-foreground font-medium">{e.note}</p>
                  <p className="mt-auto pt-2 text-[13px] font-bold text-foreground/75">{[WORD[e.kind], ...e.langs].join(", ")}</p>
                </div></>;
              const cls = "flex gap-4 rounded-[24px] overflow-hidden bg-surface border border-border";
              return <motion.li layout key={e.key} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ delay: Math.min(i, 8) * 0.04 }}>{e.animeId ? <Link to={`/anime/${e.animeId}`} className={`${cls} active:scale-[.98] transition-transform`}>{inner}</Link> : <div className={cls}>{inner}</div>}</motion.li>;
            })}
          </AnimatePresence></ul>
        )}
        <p className="px-5 mt-6 text-[13px] text-muted-foreground">Heures affichées dans ton fuseau. Sources : AniList et TMDB.</p>
      </main>
    </div>
  );
}
