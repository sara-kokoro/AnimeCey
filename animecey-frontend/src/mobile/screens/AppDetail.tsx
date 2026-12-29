import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, useScroll, useTransform } from "framer-motion";
import { Bookmark, Check, Clapperboard, CloudDownload, ExternalLink, Heart, Loader2, Play, Share2, Star, X } from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate, useParams } from "@/lib/router";
import { fetchAnime, fetchSimilar } from "@/api/animes";
import { fetchSeasonLabels } from "@/api/catalog";
import { fetchEpisodes, fetchEpisodeSizes } from "@/api/episodes";
import { addFavorite, addToWatchlist, fetchFavorites, fetchWatchlist, removeFavorite, removeFromWatchlist } from "@/api/users";
import { AdSlot } from "@/components/ads/AdSlot";
import { AnimeCredits } from "@/components/anime/AnimeCredits";
import { OfflineDownloadButton } from "@/components/player/OfflineDownloadButton";
import { ReportButton } from "@/components/report/ReportButton";
import { useAuthStore } from "@/stores/auth";
import { useDownloadsStore } from "@/stores/downloads";
import type { Language } from "@/types";
import { Navbar } from "../AppBar";
import { Fox } from "../art/Mascots";
import { art, fetchWhere, kindOf, openOutside, share, SITE } from "../lib/api";
import { Empty, Img, PosterCard, Row, cta } from "../ui";

const KIND: Record<string, string> = { free: "Gratuit", ads: "Gratuit avec pub", flatrate: "Abonnement", rent: "Location", buy: "Achat" };
type Ref = { anime: { id: number } };

export default function AppDetail() {
  const { id: raw } = useParams();
  const id = Number(raw);
  const nav = useNavigate();
  const qc = useQueryClient();
  const authed = useAuthStore((s) => s.isAuthenticated);
  const enqueue = useDownloadsStore((s) => s.requestDownloads);
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 500], [0, 130]);

  const { data: a, isLoading, isError, refetch } = useQuery({ queryKey: ["anime", id], queryFn: () => fetchAnime(id) });
  const where = useQuery({ queryKey: ["where", id], queryFn: () => fetchWhere(id), enabled: !!a && !a.playable, staleTime: 3600_000, retry: false });
  const similar = useQuery({ queryKey: ["similar", id], queryFn: () => fetchSimilar(id), enabled: !!a, staleTime: 600_000 });
  const favs = useQuery<Ref[]>({ queryKey: ["favorites"], queryFn: fetchFavorites, enabled: authed });
  const list = useQuery<Ref[]>({ queryKey: ["watchlist-app"], queryFn: () => fetchWatchlist(), enabled: authed });

  const [lang, setLang] = useState<Language | null>(null);
  const [season, setSeason] = useState(1);
  const [more, setMore] = useState(false);
  const [trailer, setTrailer] = useState(false);
  const [badLogo, setBadLogo] = useState(false);
  useEffect(() => { setLang(null); setSeason(1); setMore(false); setBadLogo(false); window.scrollTo(0, 0); }, [id]);
  const L = lang ?? a?.languages_available?.[0] ?? "VOSTFR";
  const labels = useQuery({ queryKey: ["season-labels", id], queryFn: () => fetchSeasonLabels(id), enabled: !!a?.playable });
  const eps = useQuery({ queryKey: ["episodes", id, L, season], queryFn: () => fetchEpisodes(id, L, season), enabled: !!a?.playable });
  const episodes = eps.data ?? [];
  const mine = episodes.filter((e) => e.servcey1_available);
  const sizes = useQuery({ queryKey: ["episode-sizes", id, L, season, mine.length], queryFn: () => fetchEpisodeSizes(mine.map((e) => e.id)), enabled: mine.length > 0, staleTime: 3600_000 });

  if (isLoading) return <div className="min-h-screen bg-background"><Navbar /><div className="h-[66vh] shimmer" /></div>;
  if (isError || !a) return <div className="min-h-screen bg-background pt-28"><Navbar /><Empty who="ghost" eyes="sad" title="Cette fiche joue à cache-cache." text="Le réseau n'a pas répondu à temps."><button className={cta} onClick={() => void refetch()}>Réessayer</button></Empty></div>;

  const has = (q?: Ref[]) => !!q?.some((r) => r.anime.id === id);
  const toggle = async (key: "favorites" | "watchlist-app", on: boolean, add: () => Promise<unknown>, del: () => Promise<unknown>, said: string) => {
    if (!authed) return nav("/auth");
    try {
      await (on ? del() : add());
      if (!on) toast.success(said);
      void qc.invalidateQueries({ queryKey: [key] });
    } catch { toast.error("Pas de réseau. Réessaie dans un instant."); }
  };
  const inList = has(list.data), isFav = has(favs.data);
  const seasonLabel = labels.data?.find((s) => s.number === season)?.label ?? `Saison ${season}`;
  const downloadAll = async () => {
    try {
      const n = await enqueue(mine.map((e) => ({ episodeId: e.id, animeId: id, animeTitle: a.title, episodeNumber: e.episode_number, seasonLabel, language: e.language, thumbnailUrl: e.thumbnail_url })));
      if (!n) toast.info("Tu les as déjà tous.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Téléchargement impossible."); }
  };
  const round = "flex-1 h-[72px] rounded-[22px] bg-surface border border-border flex flex-col items-center justify-center gap-1.5 text-[12.5px] font-bold active:scale-95 transition-transform";
  const text = (a.synopsis ?? "").trim();

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="relative h-[68vh] min-h-[470px] overflow-hidden">
        <motion.div style={{ y }} className="absolute inset-0"><motion.div initial={{ scale: 1.1 }} animate={{ scale: 1 }} transition={{ duration: 1.1, ease: "easeOut" }} className="w-full h-full"><Img src={a.poster_url || art(a)} className="w-full h-full object-cover object-top" eager /></motion.div></motion.div>
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/35 via-45% to-transparent" />
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.5 }} className="absolute bottom-0 inset-x-0 px-5 pb-2 text-center">
          <h1 className="font-display font-black text-[40px] leading-[1] tracking-[-1.5px]">
            {a.logo_url && !badLogo ? <img src={a.logo_url} alt={a.title} onError={() => setBadLogo(true)} className="mx-auto max-h-32 max-w-[78vw] object-contain drop-shadow-2xl" /> : a.title}
          </h1>
          <p className="mt-3.5 flex items-center justify-center gap-2.5 text-[14.5px] font-semibold text-foreground/85">
            <span className="inline-flex items-center gap-1 text-primary font-extrabold"><Star className="w-4 h-4 fill-current" />{a.score}</span><span>{kindOf(a)}</span><span>{a.year}</span>
          </p>
        </motion.div>
      </div>

      <div className="px-5 pt-5">
        {a.playable ? (
          <button className={cta} disabled={!episodes.length} onClick={() => nav(`/watch/${episodes[0].id}`)}>{eps.isLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : <Play className="w-6 h-6 fill-current" />}{episodes.length ? (a.type === "film" ? "Regarder le film" : `Regarder l'épisode ${episodes[0].episode_number}`) : eps.isLoading ? "Un instant" : "Bientôt en ligne"}</button>
        ) : a.trailer_url ? (
          <button className={cta} onClick={() => setTrailer(true)}><Clapperboard className="w-6 h-6" />Voir la bande-annonce</button>
        ) : (
          <button className={cta} onClick={() => document.getElementById("ou")?.scrollIntoView({ behavior: "smooth", block: "center" })}>Où le regarder</button>
        )}
        <div className="mt-3 flex gap-3">
          <button className={round} aria-pressed={inList} onClick={() => toggle("watchlist-app", inList, () => addToWatchlist(id, "planned"), () => removeFromWatchlist(id), "Dans ta liste. Bouh promet de ne pas y toucher.")}>{inList ? <Check className="w-6 h-6 text-primary" /> : <Bookmark className="w-6 h-6" />}Ma liste</button>
          <button className={round} aria-pressed={isFav} onClick={() => toggle("favorites", isFav, () => addFavorite(id), () => removeFavorite(id), "Coup de cœur enregistré.")}><Heart className={`w-6 h-6 ${isFav ? "fill-highlight text-highlight" : ""}`} />J'adore</button>
          <button className={round} onClick={async () => { if ((await share(a.title, `${SITE}/anime/${id}`)) === "copied") toast.success("Lien copié."); }}><Share2 className="w-6 h-6" />Partager</button>
        </div>

        {text && <div className="mt-8"><p className={`text-[16.5px] leading-[1.65] text-foreground/90 ${more ? "" : "line-clamp-4"}`}>{text}</p>{text.length > 190 && <button onClick={() => setMore((v) => !v)} className="mt-2 py-2 font-extrabold text-primary">{more ? "Replier" : "Lire la suite"}</button>}</div>}
        <div className="mt-5 flex flex-wrap gap-2">{a.genres?.map((g) => <Link key={g} to={`/genre/${encodeURIComponent(g.toLowerCase())}`} className="px-4 h-10 grid place-items-center rounded-full border border-border text-[14px] font-bold">{g}</Link>)}</div>
        <AdSlot slot="detail" className="mt-6" />
      </div>

      {!a.playable && (
        <section id="ou" className="mx-5 mt-8 rounded-[26px] bg-surface border border-border p-5">
          <div className="flex items-end gap-3">
            <h2 className="flex-1 pb-3 font-display font-black text-[25px] leading-tight tracking-[-.6px]">Où le regarder ?</h2>
            <Fox size={84} eyes="happy" className="-mt-12 shrink-0" />
          </div>
          {where.isLoading ? <div className="mt-3 h-16 rounded-2xl shimmer" /> : where.data?.providers.length ? (
            <>
              <ul className="mt-2 divide-y divide-border">{where.data.providers.slice(0, 6).map((p) => <li key={p.name} className="py-3 flex items-center gap-3.5"><Img src={p.logo_url} className="w-12 h-12 rounded-xl object-cover" /><span className="flex-1 font-extrabold">{p.name}</span><span className="text-[13.5px] text-muted-foreground font-semibold">{KIND[p.kind]}</span></li>)}</ul>
              {where.data.link && <button onClick={() => openOutside(where.data!.link!)} className="mt-3 w-full h-13 rounded-2xl border border-foreground/30 font-extrabold flex items-center justify-center gap-2">Ouvrir les plateformes<ExternalLink className="w-5 h-5" /></button>}
              <p className="mt-3 text-[12.5px] text-muted-foreground">Offres {where.data.country === "FR" ? "en France" : `du pays ${where.data.country}`}, données JustWatch via TMDB. Elles peuvent varier chez toi.</p>
            </>
          ) : <p className="mt-1 text-[15px] leading-relaxed text-muted-foreground">Je n'ai pas trouvé de plateforme pour ce titre. Ajoute-le à ta liste, on garde l'œil ouvert.</p>}
        </section>
      )}

      {a.playable && a.type !== "film" && (
        <section className="mt-10 px-5">
          <div className="flex items-end justify-between gap-3"><h2 className="font-display font-black text-[25px] tracking-[-.6px]">Les épisodes</h2>{mine.length > 1 && <button onClick={() => void downloadAll()} className="h-11 px-4 rounded-full bg-primary/12 text-primary font-extrabold text-[14px] flex items-center gap-2"><CloudDownload className="w-5 h-5" />Tout prendre</button>}</div>
          <div className="mt-4 -mx-5 px-5 flex gap-2 overflow-x-auto no-scrollbar">
            {(labels.data?.length ?? 0) > 1 && labels.data!.map((s) => <button key={s.number} aria-pressed={season === s.number} onClick={() => setSeason(s.number)} className={`shrink-0 h-11 px-5 rounded-full font-extrabold text-[14px] ${season === s.number ? "bg-foreground text-background" : "border border-border"}`}>{s.label}</button>)}
            {a.languages_available.length > 1 && a.languages_available.map((l) => <button key={l} aria-pressed={L === l} onClick={() => setLang(l)} className={`shrink-0 h-11 px-5 rounded-full font-extrabold text-[14px] ${L === l ? "bg-primary text-primary-foreground" : "border border-border"}`}>{l}</button>)}
          </div>
          <ul className="mt-5 space-y-6">{episodes.map((e) => (
            <li key={e.id}>
              <Link to={`/watch/${e.id}`} className="block relative aspect-video rounded-[22px] overflow-hidden bg-surface active:scale-[.98] transition-transform"><Img src={e.thumbnail_url || art(a)} className="w-full h-full object-cover" /><span className="absolute inset-0 grid place-items-center bg-background/20"><span className="w-16 h-16 rounded-full bg-primary text-primary-foreground grid place-items-center"><Play className="w-7 h-7 fill-current ml-1" /></span></span></Link>
              <div className="mt-3 flex items-center gap-3"><div className="flex-1 min-w-0"><h3 className="font-display font-extrabold text-[18px] leading-snug">{e.title ? `${e.episode_number}. ${e.title}` : `Épisode ${e.episode_number}`}</h3>{e.duration ? <p className="text-[13.5px] text-muted-foreground font-medium">{Math.max(1, Math.round(e.duration / 60))} min</p> : null}</div>
                <OfflineDownloadButton episode={e} animeTitle={a.title} seasonLabel={seasonLabel} size={sizes.data?.[e.id] ?? null} /></div>
            </li>))}</ul>
          {!eps.isLoading && !episodes.length && <p className="mt-6 text-muted-foreground">Rien ici pour l'instant. Essaie une autre saison ou une autre langue.</p>}
        </section>
      )}
      {a.playable && a.type === "film" && mine[0] && <div className="px-5 mt-6"><OfflineDownloadButton episode={mine[0]} animeTitle={a.title} seasonLabel="Film" size={sizes.data?.[mine[0].id] ?? null} /></div>}

      {!!similar.data?.length && <Row title="Dans le même esprit">{similar.data.slice(0, 12).map((x) => <PosterCard key={x.id} anime={x} />)}</Row>}
      <div className="px-5 mt-10"><AnimeCredits animeId={id} /><ReportButton animeId={id} className="mt-8 px-5 py-3 rounded-full" /></div>
      <div className="h-32" />

      {trailer && a.trailer_url && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[70] bg-background/95 flex flex-col justify-center" role="dialog" aria-label="Bande-annonce">
          <button onClick={() => setTrailer(false)} aria-label="Fermer" className="absolute right-4 w-12 h-12 rounded-full bg-surface grid place-items-center" style={{ top: "calc(env(safe-area-inset-top,0px) + 14px)" }}><X /></button>
          <iframe title={`Bande-annonce de ${a.title}`} src={a.trailer_url} referrerPolicy="strict-origin-when-cross-origin" className="w-full aspect-video" allow="autoplay; encrypted-media; fullscreen" allowFullScreen />
        </motion.div>
      )}
    </div>
  );
}
