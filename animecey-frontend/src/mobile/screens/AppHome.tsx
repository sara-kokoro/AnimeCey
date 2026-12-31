import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { formatDistanceToNow } from "date-fns";
import { fr } from "date-fns/locale";
import { CalendarDays, Shuffle } from "lucide-react";
import { Link } from "@/lib/router";
import { fetchFeatured, fetchAnimes, fetchLatest, fetchLiveHome, fetchTopRated, fetchTopWeek, fetchTrending } from "@/api/animes";
import { fetchCalendar } from "@/api/calendar";
import { fetchContinueWatching } from "@/api/users";
import { mediaUrl } from "@/api/blog";
import { useAuthStore } from "@/stores/auth";
import type { Anime } from "@/types";
import { Navbar } from "../AppBar";
import { CoverflowCarousel } from "@/components/home/CoverflowCarousel";
import { useBlogPack } from "../lib/blogPack";
import { useProfiles } from "../lib/profiles";
import { art, kindOf, type Resume } from "../lib/api";
import { PortalRail, ConstellationRail, ArchRail, ChartList, DeckRail, FreshRail, MosaicRail, PanelRail, RankRail, ResumeRail, Section, ShelfRail, StageRail, TicketRail, WallRail } from "../rails";
import { Empty, Img, RowSkeleton, cta } from "../ui";

/** Les genres se suivent sans se ressembler. */
const GENRE_RAILS = [ArchRail, TicketRail, WallRail, ShelfRail, MosaicRail];

/** Deux affiches à la fois : un animé et un film ou une série. */
function Duo({ pairs }: { pairs: [Anime, Anime | undefined][] }) {
  const [i, setI] = useState(0);
  const [front, setFront] = useState<0 | 1>(0);
  const n = pairs.length;
  useEffect(() => {
    if (n < 1) return;
    const t = setTimeout(() => {
      if (front === 0 && pairs[i % n][1]) setFront(1);
      else { setFront(0); setI((v) => (v + 1) % n); }
    }, 6500);
    return () => clearTimeout(t);
  }, [i, front, n, pairs]);
  if (!n) return null;
  const pair = pairs[i % n];
  const main = pair[front] ?? pair[0];
  return (
    <section aria-label="À la une" className="relative pt-[calc(env(safe-area-inset-top,0px)+74px)] pb-2 overflow-hidden">
      <AnimatePresence>
        <motion.div key={main.id} initial={{ opacity: 0 }} animate={{ opacity: 0.5 }} exit={{ opacity: 0 }} transition={{ duration: 0.9 }} className="absolute inset-0"><Img src={art(main)} className="w-full h-full object-cover blur-2xl scale-125" eager /></motion.div>
      </AnimatePresence>
      <div className="absolute inset-0 bg-gradient-to-b from-background/40 via-background/50 to-background" />
      <motion.div className="relative h-[330px]" drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.18} onDragEnd={(_, d) => { if (Math.abs(d.offset.x) > 50) { setFront(0); setI((v) => (v + (d.offset.x < 0 ? 1 : n - 1)) % n); } }}>
        <AnimatePresence mode="popLayout">
          {pair.map((a, k) => a && (
            <motion.button key={`${i}-${k}-${a.id}`} onClick={() => setFront(k as 0 | 1)} aria-label={`${kindOf(a)} : ${a.title}`} aria-pressed={front === k}
              initial={{ opacity: 0, y: 60, rotate: 0 }} animate={{ opacity: 1, y: front === k ? 0 : 26, x: pair[1] ? (k ? 72 : -72) : 0, rotate: pair[1] ? (k ? 5 : -5) : 0, scale: front === k ? 1 : 0.86, zIndex: front === k ? 2 : 1, filter: front === k ? "brightness(1)" : "brightness(.6)" }} exit={{ opacity: 0, y: -50 }} transition={{ type: "spring", stiffness: 170, damping: 21 }}
              className="absolute left-1/2 top-0 -ml-[106px] w-[212px] aspect-[2/3] rounded-[24px] overflow-hidden shadow-card">
              <Img src={a.poster_url} className="w-full h-full object-cover" eager />
            </motion.button>
          ))}
        </AnimatePresence>
      </motion.div>
      <AnimatePresence mode="wait">
        <motion.div key={main.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.28 }} className="relative px-6 pt-5 text-center">
          <h1 className="font-display font-black text-[34px] leading-[1.04] tracking-[-1.2px] line-clamp-2">{main.title}</h1>
          <p className="mt-2 text-[14px] font-semibold text-foreground/75">{[kindOf(main), main.year, main.genres?.[0]].filter(Boolean).join(", ")}</p>
          <Link to={`/anime/${main.id}`} className={`${cta} mt-5`}>Découvrir</Link>
        </motion.div>
      </AnimatePresence>
      <div className="relative mt-5 flex justify-center gap-1.5" aria-hidden="true">{pairs.map((_, k) => <span key={k} className={`h-1.5 rounded-full transition-all duration-300 ${k === i % n ? "w-8 bg-primary" : "w-1.5 bg-foreground/30"}`} />)}</div>
    </section>
  );
}

export default function AppHome() {
  const authed = useAuthStore((s) => s.isAuthenticated);
  const name = useProfiles((s) => s.current?.name);
  const featured = useQuery({ queryKey: ["featured"], queryFn: fetchFeatured, staleTime: 5 * 60_000 });
  const trending = useQuery({ queryKey: ["trending"], queryFn: fetchTrending, staleTime: 5 * 60_000 });
  const live = useQuery({ queryKey: ["live-home"], queryFn: fetchLiveHome, staleTime: 5 * 60_000 });
  const top = useQuery({ queryKey: ["top-week"], queryFn: fetchTopWeek, staleTime: 5 * 60_000 });
  const latest = useQuery({ queryKey: ["latest"], queryFn: fetchLatest, staleTime: 5 * 60_000 });
  const rated = useQuery({ queryKey: ["top-rated"], queryFn: fetchTopRated, staleTime: 5 * 60_000 });
  const filmsJp = useQuery({ queryKey: ["films-japanime"], queryFn: () => fetchAnimes({ type: "film", category: "anime", sort: "recent", limit: 12 }), staleTime: 5 * 60_000 });
  const calendar = useQuery({ queryKey: ["calendar", 0], queryFn: () => fetchCalendar(0), staleTime: 60_000 });
  const resume = useQuery<Resume[]>({ queryKey: ["continue-watching"], queryFn: fetchContinueWatching, enabled: authed });
  const blog = useBlogPack();

  const liveMix = useMemo(() => {
    const d = live.data;
    const seen = new Set<number>();
    return [...(d?.featured ?? []), ...(d?.new_releases ?? []), ...(d?.latest ?? []), ...(d?.top_rated ?? [])].filter((a) => !seen.has(a.id) && seen.add(a.id));
  }, [live.data]);
  const pairs = useMemo(() => {
    const seen = new Set<number>();
    const an = [...(featured.data ?? []), ...(trending.data ?? []), ...(latest.data ?? [])].filter((a) => a.category !== "live" && !seen.has(a.id) && seen.add(a.id));
    const len = Math.min(6, Math.max(an.length, liveMix.length));
    return Array.from({ length: len }, (_, i) => [an[i] ?? liveMix[i], an[i] ? liveMix[i] : undefined] as [Anime, Anime | undefined]);
  }, [featured.data, trending.data, latest.data, liveMix]);
  const going = (resume.data ?? []).filter((r) => (r.anime as Anime & { playable?: boolean }).playable !== false);
  const loading = !pairs.length && [featured, trending, latest, live].some((q) => q.isLoading);
  const dead = !pairs.length && !loading;
  const hour = new Date().getHours();
  const now = Date.now();
  const released = (calendar.data?.entries ?? [])
    .filter((e) => e.available || new Date(e.release_at).getTime() <= now)
    .sort((a, b) => new Date(b.release_at).getTime() - new Date(a.release_at).getTime())
    .slice(0, 16);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      {loading && <div className="pt-24 px-5"><div className="mx-auto w-[212px] aspect-[2/3] rounded-[24px] shimmer" /><div className="mt-6 mx-auto w-2/3 h-9 rounded-xl shimmer" /></div>}
      {dead && <div className="pt-24"><Empty pose="hors-ligne" eyes="sad" title="Le réseau a disparu." text="Pour une fois, ce n'est pas moi. Tes téléchargements marchent quand même.">
        <Link to="/telechargements" className={cta}>Voir mes téléchargements</Link>
        <button onClick={() => location.reload()} className="mt-2 w-full h-12 font-bold">Réessayer</button></Empty></div>}
      <Duo pairs={pairs} />

      {!dead && <div className="mt-8 px-5 grid grid-cols-2 gap-3">
        <button onClick={() => window.dispatchEvent(new Event("magi:open-surprise"))} className="h-[74px] rounded-[22px] bg-surface border border-border px-4 flex items-center gap-3 text-left font-extrabold leading-tight active:scale-[.97] transition-transform"><Shuffle className="shrink-0 w-6 h-6 text-primary" />Surprends-moi</button>
        <Link to="/calendrier" className="h-[74px] rounded-[22px] bg-surface border border-border px-4 flex items-center gap-3 font-extrabold leading-tight active:scale-[.97] transition-transform"><CalendarDays className="shrink-0 w-6 h-6 text-primary" />Ça sort quand ?</Link>
      </div>}

      {going.length > 0 && <Section title={name ? `On reprend, ${name} ?` : "On reprend ?"}><ResumeRail items={going} /></Section>}
      {released.length > 0 && <Section title="Derniers épisodes sortis" to="/calendrier"><FreshRail items={released.map((e) => ({ id: e.id, to: e.anime_id ? `/anime/${e.anime_id}` : "/calendrier", img: e.poster_url, title: e.title, episode: e.episode, note: `${e.language} · il y a ${formatDistanceToNow(new Date(e.release_at), { locale: fr })}` }))} /></Section>}
      {trending.isLoading ? <RowSkeleton /> : !!trending.data?.length && <Section title="Tout le monde en parle" to="/catalogue?sort=score"><StageRail items={trending.data.slice(0, 10)} /></Section>}
      {!!top.data?.length && <Section title="Le top 10 de la semaine"><RankRail items={top.data.slice(0, 10)} /></Section>}
      {!!liveMix.length && <Section title="Films et séries" hint="Avec de vrais acteurs." to="/catalogue?category=live"><PanelRail items={liveMix} /></Section>}
      {!!latest.data?.length && <Section title={hour >= 21 || hour < 5 ? "Arrivés cette nuit" : "Fraîchement arrivés"} to="/catalogue?sort=recent"><PortalRail items={latest.data.slice(0, 15)} /></Section>}
      {!!live.data?.films?.length && <Section title="Une séance ce soir ?" hint="Les films à voir." to="/films?category=live"><TicketRail items={live.data.films.slice(0, 12)} /></Section>}
      {!!rated.data?.length && <Section title="Les mieux notés"><div className="mt-5 px-3"><CoverflowCarousel tabs={[{ key: "rated", label: "Mieux notés", items: rated.data }, { key: "trending", label: "Tendances", items: trending.data }, { key: "week", label: "Top semaine", items: top.data }, { key: "latest", label: "Derniers ajouts", items: latest.data }]} /></div></Section>}
      {!!live.data?.series?.length && <Section title="La prochaine série ?" hint="Balaie jusqu'à trouver la tienne." to="/series?category=live"><ConstellationRail items={live.data.series.slice(0, 14)} /></Section>}
      {!!filmsJp.data?.items.length && <Section title="Films japanime" to="/films-japanime"><ArchRail items={filmsJp.data.items} /></Section>}
      {!!live.data?.top_week.length && <Section title="Top 10 films et séries"><ChartList items={live.data.top_week} /></Section>}
      {!!live.data?.new_releases?.length && <Section title="Nouveautés du moment" to="/catalogue?category=live"><WallRail items={live.data.new_releases.slice(0, 16)} /></Section>}
      {!!live.data?.top_rated?.length && <Section title="Films et séries les mieux notés" to="/catalogue?category=live"><ShelfRail items={live.data.top_rated.slice(0, 14)} /></Section>}
      {live.data?.genres.map((g, i) => { if (!g.items.length) return null; const Rail = GENRE_RAILS[i % GENRE_RAILS.length]; return <Section key={g.genre} title={g.genre} to={`/genre/${encodeURIComponent(g.genre)}?category=live`}><Rail items={g.items.slice(0, 15)} /></Section>; })}
      {!!live.data?.latest.length && <Section title="Derniers films et séries ajoutés" to="/catalogue?category=live"><MosaicRail items={live.data.latest.slice(0, 15)} /></Section>}
      {!!blog.data?.items.length && <Section title="Dans le journal" to="/blog"><div className="mt-5 px-5 space-y-5">{blog.data.items.slice(0, 3).map((p, i) => (
        <Link key={p.id} to={`/blog/${p.slug}`} className={`block active:scale-[.98] transition-transform ${i ? "grid grid-cols-[minmax(0,1fr)_112px] gap-4 items-center" : ""}`}>
          {!i && <Img src={p.cover_url ? mediaUrl(p.cover_url) : null} className="w-full aspect-video rounded-[28px] object-cover mb-4" />}
          <h3 className={`font-display font-extrabold leading-snug line-clamp-3 ${i ? "text-[17px]" : "text-[23px]"}`}>{p.title}</h3>
          {!!i && <Img src={p.cover_url ? mediaUrl(p.cover_url) : null} className="w-28 h-20 rounded-[18px] object-cover" />}
        </Link>))}</div></Section>}
      <div className="h-32" />
    </div>
  );
}
