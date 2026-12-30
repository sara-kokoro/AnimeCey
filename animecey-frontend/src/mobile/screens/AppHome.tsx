import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { formatDistanceToNow } from "date-fns";
import { fr } from "date-fns/locale";
import { CalendarDays, Shuffle, Star, Sparkles } from "lucide-react";
import { Link } from "@/lib/router";
import { fetchFeatured, fetchAnimes, fetchLatest, fetchLiveHome, fetchTopRated, fetchTopWeek, fetchTrending } from "@/api/animes";
import { fetchCalendar } from "@/api/calendar";
import { fetchContinueWatching } from "@/api/users";
import { mediaUrl } from "@/api/blog";
import { useAuthStore } from "@/stores/auth";
import type { Anime } from "@/types";
import { Navbar } from "../AppBar";
import { CoverflowCarousel } from "@/components/home/CoverflowCarousel";
import { Prank } from "../Prank";
import { useBlogPack } from "../lib/blogPack";
import { useProfiles } from "../lib/profiles";
import { art, kindOf, type Resume } from "../lib/api";
import { Empty, Img, PosterCard, Row, RowSkeleton, WideCard, cta } from "../ui";

function Posters({ title, items, to }: { title: string; items?: Anime[]; to?: string }) {
  if (!items?.length) return null;
  return <Row title={title} to={to}>{items.slice(0, 14).map((a) => <PosterCard key={a.id} anime={a} />)}</Row>;
}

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
  const going = (resume.data ?? []).filter((r) => r.anime.playable !== false);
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

      {going.length > 0 && <Row title={name ? `On reprend, ${name} ?` : "On reprend ?"}>{going.map((r) => <WideCard key={r.id} anime={r.anime} to={`/watch/${r.episode.id}`} progress={r.episode.duration ? Math.min(100, (r.progress_seconds / r.episode.duration) * 100) : 5} note={`Épisode ${r.episode.episode_number}`} />)}</Row>}
      {released.length > 0 && <Row title="Derniers épisodes sortis" to="/calendrier">{released.map((e) => (
        <Link key={e.id} to={e.anime_id ? `/anime/${e.anime_id}` : "/calendrier"} className="shrink-0 snap-start w-[70vw] max-w-[300px] active:scale-[.97] transition-transform">
          <Img src={e.poster_url} alt="" className="w-full aspect-video rounded-[22px] object-cover object-top bg-surface" />
          <h3 className="mt-3 font-display font-extrabold text-[17px] leading-snug line-clamp-1">{e.title}</h3>
          <p className="mt-0.5 text-[13px] text-muted-foreground font-medium">{`Ép. ${e.episode} · ${e.language} · il y a ${formatDistanceToNow(new Date(e.release_at), { locale: fr })}`}</p>
        </Link>))}</Row>}
      {trending.isLoading ? <RowSkeleton /> : !!trending.data?.length && <Row title="Tout le monde en parle" to="/catalogue?sort=score">{trending.data.slice(0, 12).map((a) => <WideCard key={a.id} anime={a} />)}</Row>}
      {!!liveMix.length && <Row title="Films et séries, les vrais acteurs" to="/catalogue?category=live">{liveMix.slice(0, 14).map((a) => <PosterCard key={a.id} anime={a} />)}</Row>}
      {!!top.data?.length && <Row title="Le top 10 de la semaine">{top.data.slice(0, 10).map((a, i) => <WideCard key={a.id} anime={a} rank={i + 1} />)}</Row>}
      {!!latest.data?.length && <Row title={hour >= 21 || hour < 5 ? "Fraîchement arrivés cette nuit" : "Fraîchement arrivés"} to="/catalogue?sort=recent">{latest.data.slice(0, 14).map((a) => <WideCard key={a.id} anime={a} note={`Nouveau · ${a.year} · ★ ${a.score}`} />)}</Row>}
      {!!rated.data?.length && <section className="mt-10 overflow-hidden"><div className="px-5 mb-5 flex items-center gap-3"><span className="w-1 h-7 rounded-full bg-primary" /><Star className="w-6 h-6 text-primary" /><h2 className="font-display font-black text-[25px]">Les mieux notés</h2></div><div className="px-3"><CoverflowCarousel tabs={[{ key: "rated", label: "Mieux notés", items: rated.data }, { key: "trending", label: "Tendances", items: trending.data }, { key: "week", label: "Top semaine", items: top.data }, { key: "latest", label: "Derniers ajouts", items: latest.data }]} /></div></section>}
      <Posters title="Films japanime" items={filmsJp.data?.items} to="/films-japanime" />
      {!!live.data?.top_week.length && <Row title="Top 10 films et séries">{live.data.top_week.slice(0, 10).map((a, i) => <WideCard key={a.id} anime={a} rank={i + 1} />)}</Row>}
      <Posters title="Nouveautés du moment" items={live.data?.new_releases} to="/catalogue?category=live" />
      <Posters title="Films et séries les mieux notés" items={live.data?.top_rated} to="/catalogue?category=live" />
      <Posters title="Films à voir" items={live.data?.films} to="/films?category=live" />
      <Posters title="Séries à regarder" items={live.data?.series} to="/series?category=live" />
      {live.data?.genres.map((g) => <Posters key={g.genre} title={g.genre} items={g.items} to={`/genre/${encodeURIComponent(g.genre)}?category=live`} />)}
      {!!live.data?.latest.length && <Row title="Derniers films et séries ajoutés" to="/catalogue?category=live">{live.data.latest.slice(0, 14).map((a) => <WideCard key={a.id} anime={a} />)}</Row>}
      {!!blog.data?.items.length && <Row title="Dans le journal" to="/blog">{blog.data.items.slice(0, 6).map((p) => (
        <Link key={p.id} to={`/blog/${p.slug}`} className="shrink-0 snap-start w-[78vw] max-w-[330px]">
          <Img src={p.cover_url ? mediaUrl(p.cover_url) : null} className="w-full aspect-video rounded-[22px] object-cover" />
          <h3 className="mt-3 font-display font-extrabold text-[18px] leading-snug line-clamp-2">{p.title}</h3>
        </Link>))}</Row>}
      <div className="h-32" />
      <Prank />
    </div>
  );
}
