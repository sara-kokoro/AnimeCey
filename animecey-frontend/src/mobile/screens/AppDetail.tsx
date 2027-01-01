import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, useScroll, useTransform } from "framer-motion";
import { Bookmark, Check, Clapperboard, CloudDownload, Heart, Loader2, Play, Share2, Star, X } from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate, useParams } from "@/lib/router";
import { fetchAnime, fetchSimilar } from "@/api/animes";
import { ensureSeason, fetchSeasonLabels } from "@/api/catalog";
import { fetchEpisodes, fetchEpisodeSizes } from "@/api/episodes";
import { addFavorite, addToWatchlist, fetchFavorites, fetchWatchlist, removeFavorite, removeFromWatchlist } from "@/api/users";
import { AdSlot } from "@/components/ads/AdSlot";
import { AnimeCredits } from "@/components/anime/AnimeCredits";
import { OfflineDownloadButton } from "@/components/player/OfflineDownloadButton";
import { ReportButton } from "@/components/report/ReportButton";
import { sendReport } from "@/api/reports";
import { useEntitlements } from "@/lib/entitlements";
import { announceLimit, handledLimit } from "@/lib/limits";
import { useAuthStore } from "@/stores/auth";
import { useDownloadsStore } from "@/stores/downloads";
import { canSelect } from "../lib/downloadRules";
import type { Language } from "@/types";
import { Navbar } from "../AppBar";
import { Fox } from "../art/Mascots";
import { art, kindOf, openOutside, share, SITE } from "../lib/api";
import { Empty, Img, PosterCard, Row, cta } from "../ui";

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
  const similar = useQuery({ queryKey: ["similar", id], queryFn: () => fetchSimilar(id), enabled: !!a, staleTime: 600_000 });
  const favs = useQuery<Ref[]>({ queryKey: ["favorites"], queryFn: fetchFavorites, enabled: authed });
  const list = useQuery<Ref[]>({ queryKey: ["watchlist-app"], queryFn: () => fetchWatchlist(), enabled: authed });

  const [lang, setLang] = useState<Language | null>(null);
  const [season, setSeason] = useState(1);
  const [sel, setSel] = useState<number[] | null>(null);
  const { plan } = useEntitlements();
  const [more, setMore] = useState(false);
  const [trailer, setTrailer] = useState(false);
  const [badLogo, setBadLogo] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [checkingSeason, setCheckingSeason] = useState(false);
  useEffect(() => { setLang(null); setSeason(1); setMore(false); setBadLogo(false); setPreparing(false); window.scrollTo(0, 0); }, [id]);
  // Comme sur le site : un titre est lisible sauf si le serveur dit explicitement le contraire.
  const playable = !!a;
  const watchLabel = a?.type === "film" ? "Regarder le film" : a?.category === "live" ? "Regarder la série" : "Regarder l'animé";
  const L = lang ?? a?.languages_available?.[0] ?? "VOSTFR";
  const labels = useQuery({ queryKey: ["season-labels", id], queryFn: () => fetchSeasonLabels(id), enabled: playable });
  const eps = useQuery({ queryKey: ["episodes", id, L, season], queryFn: () => fetchEpisodes(id, L, season), enabled: playable, refetchInterval: preparing ? 6000 : false });
  const episodes = eps.data ?? [];
  // La saison ou la langue demandées n'existent pas toujours (film rangé en « saison 2 », fichier seulement en VF) :
  // on prend ce que le serveur possède vraiment, au lieu de laisser un bouton grisé sans explication.
  useEffect(() => {
    const nums = labels.data?.map((s) => s.number) ?? [];
    if (nums.length && !nums.includes(season)) setSeason(nums[0]);
  }, [labels.data, season]);
  const [triedLangs, setTriedLangs] = useState<string[]>([]);
  useEffect(() => setTriedLangs([]), [id]);
  useEffect(() => {
    if (!a || eps.isLoading || episodes.length || (a.episodes_count ?? 0) === 0) return;
    const other = (a.languages_available ?? []).find((l) => l !== L && !triedLangs.includes(l));
    if (!other) return;
    setTriedLangs((t) => [...t, L]);
    setLang(other);
  }, [a, eps.isLoading, episodes.length, L, triedLangs]);
  // Saison pas encore récupérée : on demande sa préparation, puis la liste se rafraîchit seule.
  useEffect(() => {
    if (!playable || eps.isLoading || episodes.length || !labels.data?.length) {
      setPreparing(false);
      return;
    }
    let stale = false;
    setCheckingSeason(true);
    const timer = window.setTimeout(() => { if (!stale) { setCheckingSeason(false); setPreparing(false); } }, 30_000);
    ensureSeason(id, L, season)
      .then((x) => { if (!stale) setPreparing(x.preparing); })
      .catch(() => { if (!stale) setPreparing(false); })
      .finally(() => { if (!stale) setCheckingSeason(false); });
    return () => { stale = true; window.clearTimeout(timer); };
  }, [id, L, season, playable, eps.isLoading, episodes.length, labels.data?.length]);
  const mine = episodes.filter((e) => e.servcey1_available);
  const sizes = useQuery({ queryKey: ["episode-sizes", id, L, season, mine.length], queryFn: () => fetchEpisodeSizes(mine.map((e) => e.id)), enabled: mine.length > 0, staleTime: 3600_000 });

  if (isLoading) return <div className="min-h-screen bg-background"><Navbar /><div className="h-[66vh] shimmer" /></div>;
  if (isError || !a) return <div className="min-h-screen bg-background pt-28"><Navbar /><Empty who="ghost" eyes="sad" title={navigator.onLine ? "Cette fiche joue à cache-cache." : "Oups, pas de connexion internet."} text="Reconnecte-toi, ou regarde tes téléchargements."><button className={cta} onClick={() => void refetch()}>Réessayer</button><Link to="/telechargements" className="mt-3 h-12 grid place-items-center font-extrabold">Mes téléchargements</Link></Empty></div>;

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
      const n = await enqueue(mine.filter((e) => sel?.includes(e.id)).map((e) => ({ episodeId: e.id, animeId: id, animeTitle: a.title, episodeNumber: e.episode_number, seasonLabel, language: e.language, thumbnailUrl: e.thumbnail_url })));
      setSel(null);
      if (n) toast.success(`${n} en téléchargement.`);
    } catch (e) { if (!handledLimit(e)) toast.error(e instanceof Error ? e.message : "Téléchargement impossible."); }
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
        <button className={cta} disabled={!episodes.length} onClick={() => nav(`/watch/${episodes[0].id}`)}>{eps.isLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : <Play className="w-6 h-6 fill-current" />}{episodes.length ? (watchLabel) : eps.isLoading ? "Un instant" : preparing ? "Préparation des épisodes" : watchLabel}</button>
        {a.trailer_url && <button className="mt-3 w-full h-12 font-extrabold flex items-center justify-center gap-2" onClick={() => setTrailer(true)}><Clapperboard className="w-5 h-5" />Bande-annonce</button>}
        <div className="mt-3 flex gap-3">
          <button className={round} aria-pressed={inList} onClick={() => toggle("watchlist-app", inList, () => addToWatchlist(id, "planned"), () => removeFromWatchlist(id), "Dans ta liste. Bouh promet de ne pas y toucher.")}>{inList ? <Check className="w-6 h-6 text-primary" /> : <Bookmark className="w-6 h-6" />}Ma liste</button>
          <button className={round} aria-pressed={isFav} onClick={() => toggle("favorites", isFav, () => addFavorite(id), () => removeFavorite(id), "Coup de cœur enregistré.")}><Heart className={`w-6 h-6 ${isFav ? "fill-highlight text-highlight" : ""}`} />J'adore</button>
          <button className={round} onClick={async () => { if ((await share(a.title, `${SITE}/anime/${id}`)) === "copied") toast.success("Lien copié."); }}><Share2 className="w-6 h-6" />Partager</button>
        </div>

        {text && <div className="mt-8"><p className={`text-[16.5px] leading-[1.65] text-foreground/90 ${more ? "" : "line-clamp-4"}`}>{text}</p>{text.length > 190 && <button onClick={() => setMore((v) => !v)} className="mt-2 py-2 font-extrabold text-primary">{more ? "Replier" : "Lire la suite"}</button>}</div>}
        <div className="mt-5 flex flex-wrap gap-2">{a.genres?.map((g) => <Link key={g} to={`/genre/${encodeURIComponent(g.toLowerCase())}`} className="px-4 h-10 grid place-items-center rounded-full border border-border text-[14px] font-bold">{g}</Link>)}</div>
        <AdSlot slot="detail" className="mt-6" />
      </div>

      {playable && a.type !== "film" && (
        <section className="mt-10 px-5">
          <div className="flex items-end justify-between gap-3"><h2 className="font-display font-black text-[25px] tracking-[-.6px]">Les épisodes</h2>{mine.length > 0 && <button disabled={sel !== null && !sel.length} onClick={() => (sel ? void downloadAll() : setSel([]))} className="shrink-0 min-h-11 px-4 rounded-full bg-primary text-primary-foreground font-extrabold text-[13px] flex items-center gap-2 disabled:opacity-40"><CloudDownload className="w-5 h-5" />{sel ? `Télécharger la sélection (${sel.length})` : "Sélectionner"}</button>}</div>
          <div className="mt-4 -mx-5 px-5 flex gap-2 overflow-x-auto no-scrollbar">
            {(labels.data?.length ?? 0) > 1 && labels.data!.map((s) => <button key={s.number} aria-pressed={season === s.number} onClick={() => { setSeason(s.number); setSel(null); setPreparing(false); }} className={`shrink-0 h-11 px-5 rounded-full font-extrabold text-[14px] ${season === s.number ? "bg-foreground text-background" : "border border-border"}`}>{s.label}</button>)}
            {a.languages_available.length > 1 && a.languages_available.map((l) => <button key={l} aria-pressed={L === l} onClick={() => { setLang(l); setSel(null); }} className={`shrink-0 h-11 px-5 rounded-full font-extrabold text-[14px] ${L === l ? "bg-primary text-primary-foreground" : "border border-border"}`}>{l}</button>)}
          </div>
          <ul className="mt-5 space-y-6">{episodes.map((e) => (
            <li key={e.id}>
              {sel && e.servcey1_available && <button aria-pressed={sel.includes(e.id)} onClick={() => { if (sel.includes(e.id)) return setSel(sel.filter((x) => x !== e.id)); if (!canSelect(plan, sel.length)) { announceLimit("selection"); return; } setSel([...sel, e.id]); }} className={`mb-2 w-full h-12 rounded-2xl border-2 border-primary font-extrabold ${sel.includes(e.id) ? "bg-primary text-primary-foreground" : ""}`}>{sel.includes(e.id) ? "✓ Sélectionné" : `Sélectionner l'épisode ${e.episode_number}`}</button>}
              <Link to={`/watch/${e.id}`} className="block relative aspect-video rounded-[22px] overflow-hidden bg-surface active:scale-[.98] transition-transform"><Img src={e.thumbnail_url || art(a)} className="w-full h-full object-cover" /><span className="absolute inset-0 grid place-items-center bg-background/20"><span className="w-16 h-16 rounded-full bg-primary text-primary-foreground grid place-items-center"><Play className="w-7 h-7 fill-current ml-1" /></span></span></Link>
              <div className="mt-3 flex items-center gap-3"><div className="flex-1 min-w-0"><h3 className="font-display font-extrabold text-[18px] leading-snug">{e.title ? `${e.episode_number}. ${e.title}` : `Épisode ${e.episode_number}`}</h3>{e.duration ? <p className="text-[13.5px] text-muted-foreground font-medium">{Math.max(1, Math.round(e.duration / 60))} min</p> : null}</div>
                <OfflineDownloadButton episode={e} animeTitle={a.title} seasonLabel={seasonLabel} size={sizes.data?.[e.id] ?? null} /></div>
            </li>))}</ul>
          {(eps.isLoading || eps.isFetching || checkingSeason || preparing) && !episodes.length ? (
            <div className="mt-5 rounded-[24px] bg-surface border-2 border-primary p-5 flex items-center gap-4" role="status"><Loader2 className="w-8 h-8 shrink-0 animate-spin text-primary" /><p className="font-extrabold text-[17px]">Un instant, les épisodes de la {seasonLabel.toLowerCase()} chargent…</p></div>
          ) : !episodes.length && (
            <div className="mt-5 rounded-[24px] bg-primary/15 border-2 border-primary p-5">
              <h3 className="font-display font-black text-[23px] leading-tight">{seasonLabel} pas encore disponible</h3>
              <p className="mt-2 text-[15px]">Elle n'est pas encore sur MagiStream, ou elle n'est pas encore sortie.</p>
              <button className={`${cta} mt-4`} onClick={() => sendReport({ kind: "missing_episode", anime_id: id, message: `Demande : ${a.title}, ${seasonLabel} (${L})` }).then(() => toast.success("Demande envoyée."), () => toast.error("Envoi impossible, réessaie."))}>Demander quand même</button>
            </div>
          )}
        </section>
      )}
      {playable && a.type === "film" && mine[0] && <div className="px-5 mt-6"><OfflineDownloadButton episode={mine[0]} animeTitle={a.title} seasonLabel="Film" size={sizes.data?.[mine[0].id] ?? null} /></div>}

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
