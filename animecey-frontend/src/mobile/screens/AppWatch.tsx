/** Page de lecture : le lecteur reste en haut, tout le reste défile dessous. */
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { AudioLines, Check, ChevronLeft, CloudDownload, Grid3x3, Heart, List, ListChecks, Loader2, Maximize, MessageCircle, Play, RotateCcw, SkipBack, X } from "lucide-react";
import { toast } from "sonner";
import { fetchAnime } from "@/api/animes";
import { fetchAutoStream, fetchEpisodeServers, fetchSeasonLabels } from "@/api/catalog";
import { fetchEpisode, fetchEpisodes, fetchEpisodeSizes, fetchLikeStatus, getStreamUrl, likeEpisode, unlikeEpisode } from "@/api/episodes";
import { AdSlot } from "@/components/ads/AdSlot";
import { CommentSection } from "@/components/comments/CommentSection";
import { PrerollGate } from "@/components/player/PrerollGate";
import { ServCeyPlayer } from "../player/ServCeyPlayer";
import { ReportButton } from "@/components/report/ReportButton";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { useEntitlements } from "@/lib/entitlements";
import { fmtSize } from "@/lib/fileSize";
import { announceLimit, handledLimit } from "@/lib/limits";
import { hasVideo } from "@/lib/offlineDb";
import { Link, useNavigate, useParams } from "@/lib/router";
import { trackView } from "@/lib/track";
import { useDownloadsStore } from "@/stores/downloads";
import type { Episode, Language } from "@/types";
import { art } from "../lib/api";
import { canSelect } from "../lib/downloadRules";
import { enterTv } from "../lib/tv";
import { Stage } from "../player/Stage";
import { Empty, Img, cta } from "../ui";

const CHUNK = 50;
const dock = "w-full h-[78px] rounded-[24px] bg-surface border border-border px-1 flex flex-col items-center justify-center gap-2 text-[12.5px] font-bold active:scale-95 transition-transform";
/** Part déjà regardée, d'après la position retenue par le lecteur. */
const seen = (e: Episode) => { try { const s = Number(localStorage.getItem(`servcey:pos:${e.id}`)) || 0; return e.duration ? Math.min(1, s / e.duration) : 0; } catch { return 0; } };
const minutes = (e?: Episode | null) => (e?.duration ? `${Math.max(1, Math.round(e.duration / 60))} min` : "");

/** Télécharger, dans la barre d'actions : un anneau suit la progression. */
function DownloadDock({ episode, title, seasonLabel }: { episode: Episode; title: string; seasonLabel: string }) {
  const { requestDownloads, removeTask, retryTask } = useDownloadsStore();
  const task = useDownloadsStore((s) => s.tasks.find((t) => t.episodeId === episode.id));
  const [saved, setSaved] = useState(false);
  useEffect(() => { let off = false; void hasVideo(episode.id).then((v) => !off && setSaved(v)); return () => { off = true; }; }, [episode.id, task?.status]);
  const size = useQuery({ queryKey: ["episode-size", episode.id], queryFn: () => fetchEpisodeSizes([episode.id]), enabled: episode.servcey1_available, staleTime: 3600_000 }).data?.[episode.id];
  const busy = task?.status === "downloading" || task?.status === "pending";
  const done = saved || task?.status === "done";
  if (!episode.servcey1_available) return <button disabled className={`${dock} opacity-40`}><CloudDownload className="w-6 h-6" />Indisponible</button>;
  const click = async () => {
    if (done) { toast.info("Cet épisode est déjà dans Hors ligne."); return; }
    if (busy) { removeTask(episode.id); toast.info("Téléchargement annulé."); return; }
    if (task?.status === "error") { retryTask(episode.id); return; }
    try { await requestDownloads([{ episodeId: episode.id, animeId: episode.anime_id, animeTitle: title, episodeNumber: episode.episode_number, seasonLabel, language: episode.language, thumbnailUrl: episode.thumbnail_url }]); }
    catch (e) { if (!handledLimit(e)) toast.error(e instanceof Error ? e.message : "Téléchargement impossible."); }
  };
  return (
    <button onClick={() => void click()} aria-label={busy ? "Annuler le téléchargement" : done ? "Épisode téléchargé" : "Télécharger l'épisode"} className={`${dock} ${done || busy ? "" : "!bg-primary !text-primary-foreground !border-primary"}`}>
      {busy ? <span className="relative w-6 h-6 grid place-items-center"><svg viewBox="0 0 24 24" className="absolute inset-0 -rotate-90" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="var(--border)" strokeWidth="3" /><circle cx="12" cy="12" r="10" fill="none" stroke="var(--primary)" strokeWidth="3" strokeLinecap="round" pathLength={100} strokeDasharray={`${task?.progress ?? 0} 100`} className="transition-all duration-500" /></svg><X className="w-3 h-3" /></span>
        : done ? <Check className="w-6 h-6 text-primary" /> : task?.status === "error" ? <RotateCcw className="w-6 h-6" /> : <CloudDownload className="w-6 h-6" />}
      {busy ? (task?.status === "downloading" ? `${task.progress} %` : "En attente") : done ? "Dans ta poche" : task?.status === "error" ? "Réessayer" : size ? fmtSize(size) : "Télécharger"}
    </button>
  );
}

export default function AppWatch() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const { plan } = useEntitlements();
  const enqueue = useDownloadsStore((s) => s.requestDownloads);
  const [serverKey, setServerKey] = useState<string | null>(null);
  const [language, setLanguage] = useState<Language | null>(null);
  const [like, setLike] = useState({ on: false, n: 0 });
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [sheet, setSheet] = useState(false);
  const [tab, setTab] = useState<"episodes" | "avis">("episodes");
  const [grid, setGrid] = useState(false);
  const [chunk, setChunk] = useState<number | null>(null);
  const [picked, setPicked] = useState<Set<number> | null>(null);

  const { data: episode, isLoading: loadingEp } = useQuery({ queryKey: ["episode", id], queryFn: () => fetchEpisode(id), enabled: !!id });
  // Pendant le chargement de l'épisode suivant, la page garde l'ancien : rien ne clignote et le plein écran tient.
  const last = useRef<Episode>(undefined);
  if (episode) last.current = episode;
  const ep = episode ?? (loadingEp ? last.current : undefined);

  useEffect(() => {
    setLoading(true); setChunk(null); setServerKey(null); setNotice("");
  }, [id]);
  useEffect(() => {
    if (!episode) return;
    trackView(episode.id, episode.anime_id);
    setLike({ on: false, n: episode.likes_count });
    let off = false;
    fetchLikeStatus(episode.id).then((r) => { if (!off) setLike({ on: r.liked, n: r.likes_count }); }).catch(() => undefined);
    return () => { off = true; };
  }, [episode?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleLike = async () => {
    if (!episode) return;
    const before = like;
    setLike({ on: !like.on, n: Math.max(0, like.n + (like.on ? -1 : 1)) });
    try { const r = before.on ? await unlikeEpisode(episode.id) : await likeEpisode(episode.id); setLike({ on: r.liked, n: r.likes_count }); }
    catch { setLike(before); }
  };

  const animeId = ep?.anime_id;
  const season = ep?.season_number ?? 1;
  const lang = (language ?? ep?.language ?? "VOSTFR") as Language;
  const { data: anime } = useQuery({ queryKey: ["anime", animeId], queryFn: () => fetchAnime(animeId!), enabled: !!animeId });
  const { data: episodes = [] } = useQuery({ queryKey: ["episodes", animeId, lang, season], queryFn: () => fetchEpisodes(animeId!, lang, season), enabled: !!animeId });
  const { data: labels = [] } = useQuery({ queryKey: ["season-labels", animeId], queryFn: () => fetchSeasonLabels(animeId!), enabled: !!animeId });
  const { data: servers = [], isLoading: loadingServers } = useQuery({ queryKey: ["episode-servers", id], queryFn: () => fetchEpisodeServers(id), enabled: !!id });

  // Changer de langue = ouvrir le même épisode dans l'autre langue (autre ligne en base).
  const switchLanguage = async (l: Language) => {
    setNotice("");
    if (!episode || !animeId || l === episode.language) { setLanguage(l); return; }
    try {
      const match = (await fetchEpisodes(animeId, l, season)).find((e) => e.episode_number === episode.episode_number);
      if (match) { setLanguage(l); setSheet(false); navigate(`/watch/${match.id}`); }
      else setNotice(`L'épisode ${episode.episode_number} n'est pas encore disponible en ${l}.`);
    } catch { setNotice("Impossible de changer de langue pour le moment."); }
  };

  // ServCey 1 (nos fichiers) passe en premier quand il existe.
  const options = [
    ...(episode?.servcey1_available ? [{ value: "servcey1", label: "ServCey 1" }] : []),
    ...servers.map((s) => ({ value: `srv:${s.id}`, label: s.label })),
    ...(episode?.servcey2_available ? [{ value: "servcey2", label: "ServCey 2" }] : []),
  ];
  if (!loadingServers && episode && !options.length) options.push({ value: "auto", label: "Serveur 1" });
  const selected = options.find((o) => o.value === serverKey) ?? options[0];
  const key = selected?.value ?? "";
  const external = servers.find((s) => `srv:${s.id}` === key);
  const stream = useQuery({
    queryKey: ["stream", id, key],
    queryFn: () => (key === "servcey1" || key === "servcey2" ? getStreamUrl(id, key) : fetchAutoStream(id)),
    enabled: !!id && !loadingServers && !external && key !== "",
    retry: false,
    staleTime: 3600_000, // le lien signé vit 6 à 12 h
    refetchOnWindowFocus: false,
  });
  const url = external?.url ?? stream.data?.url;
  const direct = !external && (stream.data as { type?: string } | undefined)?.type === "mp4";
  const noSource = !!episode && !loadingServers && !url && (stream.isFetched || stream.isError);

  const index = episodes.findIndex((e) => e.id === ep?.id);
  const prev = index > 0 ? episodes[index - 1] : null;
  const next = index >= 0 && index < episodes.length - 1 ? episodes[index + 1] : null;
  const chunks = Math.ceil(episodes.length / CHUNK);
  const part = Math.min(chunk ?? Math.max(0, Math.floor(index / CHUNK)), Math.max(0, chunks - 1));
  const shown = useMemo(() => episodes.slice(part * CHUNK, (part + 1) * CHUNK), [episodes, part]);
  const chunkBar = useRef<HTMLButtonElement>(null);
  useEffect(() => { const el = chunkBar.current; el?.parentElement?.scrollTo({ left: el.offsetLeft - (el.parentElement.clientWidth - el.offsetWidth) / 2 }); }, [part, chunks]);

  if (!ep && !loadingEp)
    return <div className="min-h-screen bg-background grid content-center"><Empty who="ghost" title={navigator.onLine ? "Cet épisode est indisponible." : "Oups, pas de connexion internet."} text="Reconnecte-toi pour regarder en ligne, ou ouvre tes téléchargements."><Link to="/telechargements" className={cta}>Mes téléchargements</Link><button onClick={() => location.reload()} className="mt-3 w-full h-12 font-bold">Réessayer</button><button onClick={() => navigate("/")} className="w-full h-12 font-bold text-foreground/75">Accueil</button></Empty></div>;

  const seasonLabel = labels.find((s) => s.number === season)?.label ?? `Saison ${season}`;
  const isFilm = anime?.type === "film";
  const title = anime?.title ?? "";
  const cover = ep?.thumbnail_url || (anime ? art(anime) : "");
  const heading = isFilm ? title : `Épisode ${ep?.episode_number ?? ""}`;

  const pick = (e: Episode) => {
    if (!picked) { navigate(`/watch/${e.id}`); return; }
    if (!e.servcey1_available) return;
    const s = new Set(picked);
    if (!s.delete(e.id)) { if (!canSelect(plan, s.size)) { announceLimit("selection"); return; } s.add(e.id); }
    setPicked(s);
  };
  const downloadPicked = async () => {
    const items = episodes.filter((e) => picked?.has(e.id)).map((e) => ({ episodeId: e.id, animeId: e.anime_id, animeTitle: title || "Anime", episodeNumber: e.episode_number, seasonLabel, language: e.language, thumbnailUrl: e.thumbnail_url }));
    try { const n = await enqueue(items); setPicked(null); if (n) toast.success(`${n} épisode${n > 1 ? "s" : ""} en téléchargement.`); }
    catch (e) { if (!handledLimit(e)) toast.error(e instanceof Error ? e.message : "Téléchargement impossible."); }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="px-3 flex items-center gap-1" style={{ paddingTop: "env(safe-area-inset-top,0px)" }}>
        <button onClick={() => (history.length > 1 ? navigate(-1) : navigate("/"))} aria-label="Retour" className="shrink-0 w-12 h-14 grid place-items-center active:scale-90 transition-transform"><ChevronLeft className="w-7 h-7" /></button>
        <Link to={animeId ? `/anime/${animeId}` : "/"} className="flex-1 min-w-0 font-display font-extrabold text-[18px] truncate">{title}</Link>
        <button onClick={() => void enterTv()} className="shrink-0 h-10 px-4 mr-1 rounded-full bg-surface border border-border font-bold text-[13.5px] flex items-center gap-2 active:scale-95 transition-transform"><Maximize className="w-4 h-4 text-primary" />Plein écran</button>
      </header>

      <Stage className="sticky z-40" exitButton={!direct || !url}>
        {/* Halo : l'image de l'épisode, en attendant la vidéo */}
        {(!url || loading) && cover && <img src={cover} alt="" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover opacity-45" />}
        {(!url || (loading && !direct)) && !noSource && <div className="absolute inset-0 grid place-items-center"><Loader2 className="w-11 h-11 text-primary animate-spin" /></div>}
        {episode && url && (
          <PrerollGate key={episode.id} enabled={plan === "free"}>
            {direct ? (
              <ServCeyPlayer key={`${episode.id}-${key}`} src={url} poster={cover} title={title} subtitle={isFilm ? String(anime?.year ?? "") : `${seasonLabel} · Épisode ${episode.episode_number} · ${episode.language}`} storageKey={String(episode.id)} onReady={() => setLoading(false)} hasNext={!!next} onNext={() => next && navigate(`/watch/${next.id}`)} />
            ) : (
              <motion.iframe key={`${episode.id}-${key}`} src={url} title={`${title}, ${heading}`} className="relative w-full h-full" allow="autoplay; encrypted-media; fullscreen" allowFullScreen onLoad={() => setLoading(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }} />
            )}
          </PrerollGate>
        )}
        {noSource && <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center gap-4 text-white text-center px-8"><p className="font-bold">{(anime as (typeof anime & { playable?: boolean }))?.playable === false ? "Ce titre n'est pas diffusé sur MagiStream." : "Ce serveur ne répond pas."}</p>{options.length > 1 ? <button onClick={() => setSheet(true)} className="h-11 px-5 rounded-full bg-primary text-primary-foreground font-extrabold">Changer de serveur</button> : <button onClick={() => void stream.refetch()} className="h-11 px-5 rounded-full bg-primary text-primary-foreground font-extrabold">Réessayer</button>}</div>}
      </Stage>

      <main className="px-5" style={{ paddingBottom: "calc(env(safe-area-inset-bottom,0px) + 120px)" }}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={ep?.id ?? "vide"} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.22 }} className="pt-6 min-h-[92px]">
            {ep ? <><h1 className="font-display font-black text-[34px] leading-[1.02] tracking-[-1.3px]">{heading}</h1>{ep.title && !isFilm && ep.title !== heading && <p className="mt-2 font-display font-bold text-[19px] leading-snug text-foreground/90">{ep.title}</p>}<p className="mt-2.5 text-[14.5px] font-semibold text-muted-foreground">{[isFilm ? anime?.year : seasonLabel, ep.language, minutes(ep)].filter(Boolean).join(" · ")}</p></> : <div className="h-10 w-2/3 rounded-xl shimmer" />}
          </motion.div>
        </AnimatePresence>

        {ep && (
          <div className="mt-6 grid grid-cols-4 gap-2.5">
            <button onClick={() => void toggleLike()} aria-pressed={like.on} aria-label="J'aime" className={dock}><motion.span key={String(like.on)} initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 480, damping: 12 }}><Heart className={`w-6 h-6 ${like.on ? "fill-highlight text-highlight" : ""}`} /></motion.span>{like.n}</button>
            <DownloadDock episode={ep} title={title || "Anime"} seasonLabel={isFilm ? "Film" : seasonLabel} />
            <button onClick={() => setSheet(true)} aria-label="Changer la langue ou le serveur" className={dock}><AudioLines className="w-6 h-6" /><span className="max-w-full truncate">{ep.language}</span></button>
            <ReportButton episodeId={ep.id} animeId={anime?.id} label="Signaler" className={`${dock} px-1 py-1 [&_svg]:w-6 [&_svg]:h-6`} />
          </div>
        )}

        {!isFilm && ep && (
          <div className="mt-3 flex gap-2.5">
            {prev && <button onClick={() => navigate(`/watch/${prev.id}`)} aria-label={`Épisode précédent, ${prev.episode_number}`} className="shrink-0 w-[64px] rounded-[24px] bg-surface border border-border grid place-items-center active:scale-95 transition-transform"><SkipBack className="w-6 h-6 fill-current" /></button>}
            {next ? (
              <button onClick={() => navigate(`/watch/${next.id}`)} className="flex-1 min-w-0 h-[88px] rounded-[24px] bg-surface border border-border overflow-hidden flex items-center gap-3 text-left active:scale-[.98] transition-transform">
                <Img src={next.thumbnail_url || cover} className="shrink-0 w-[84px] h-full object-cover" />
                <span className="flex-1 min-w-0"><span className="block text-[13px] font-semibold text-muted-foreground">À suivre</span><span className="block font-display font-black text-[17px] leading-tight truncate">Épisode {next.episode_number}</span></span>
                <span className="shrink-0 mr-3 w-11 h-11 rounded-full bg-primary text-primary-foreground grid place-items-center"><Play className="w-5 h-5 fill-current ml-0.5" /></span>
              </button>
            ) : index >= 0 && <div className="flex-1 h-[72px] rounded-[24px] border border-dashed border-border flex items-center px-5 font-semibold text-[15px] text-muted-foreground">Tu es au dernier épisode disponible.</div>}
          </div>
        )}
        <AdSlot slot="watch" className="mt-5" />

        <div role="tablist" className="mt-9 flex gap-7 border-b border-border">
          {([["episodes", isFilm ? "Versions" : "Épisodes"], ["avis", "Commentaires"]] as const).map(([t, l]) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`relative h-13 font-display font-black text-[20px] tracking-[-.4px] transition-colors ${tab === t ? "" : "text-muted-foreground"}`}>{l}{t === "avis" && !!ep?.comments_count && <span className="ml-1.5 text-[14px] text-primary">{ep.comments_count}</span>}{tab === t && <motion.span layoutId="watch-tab" transition={{ type: "spring", stiffness: 420, damping: 34 }} className="absolute inset-x-0 -bottom-px h-[3px] rounded-full bg-primary" />}</button>
          ))}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {tab === "avis" && ep ? (
            <motion.div key="avis" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.2 }} className="pt-6"><CommentSection episodeId={ep.id} /></motion.div>
          ) : (
            <motion.section key="episodes" aria-label="Épisodes" initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.2 }} className="pt-5">
              <div className="flex items-center gap-2">
                <span className="flex-1 min-w-0 truncate font-semibold text-[15px] text-muted-foreground">{seasonLabel}{episodes.length > 1 ? `, ${episodes.length} épisodes` : ""}</span>
                {episodes.some((e) => e.servcey1_available) && <button onClick={() => setPicked(picked ? null : new Set())} aria-label={picked ? "Annuler la sélection" : "Sélectionner des épisodes à télécharger"} className={`w-11 h-11 rounded-full grid place-items-center border transition-colors ${picked ? "bg-primary border-primary text-primary-foreground" : "bg-surface border-border"}`}>{picked ? <X className="w-5 h-5" /> : <ListChecks className="w-5 h-5" />}</button>}
                <button onClick={() => setGrid((v) => !v)} aria-label={grid ? "Afficher en liste" : "Afficher les numéros"} className="w-11 h-11 rounded-full grid place-items-center bg-surface border border-border">{grid ? <List className="w-5 h-5" /> : <Grid3x3 className="w-5 h-5" />}</button>
              </div>
              {chunks > 1 && <div className="relative mt-4 -mx-5 px-5 flex gap-2 overflow-x-auto no-scrollbar">{Array.from({ length: chunks }, (_, i) => { const first = episodes[i * CHUNK]; const end = episodes[Math.min(episodes.length, (i + 1) * CHUNK) - 1]; return <button key={i} ref={i === part ? chunkBar : undefined} aria-pressed={i === part} onClick={() => setChunk(i)} className={`shrink-0 h-11 px-4 rounded-full font-extrabold text-[14px] tabular-nums transition-colors ${i === part ? "bg-foreground text-background" : "border border-border"}`}>{first.episode_number} à {end.episode_number}</button>; })}</div>}
              <motion.div key={`${part}-${grid}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24 }} className={grid ? "mt-5 grid grid-cols-5 gap-2.5" : "mt-3"}>
                {shown.map((e) => {
                  const on = e.id === ep?.id, chosen = !!picked?.has(e.id), off = !!picked && !e.servcey1_available, done = seen(e);
                  if (grid) return <button key={e.id} disabled={off} aria-current={on || undefined} aria-pressed={picked ? chosen : undefined} aria-label={`Épisode ${e.episode_number}`} onClick={() => pick(e)} className={`relative overflow-hidden aspect-square rounded-[18px] font-display font-black text-[19px] tabular-nums active:scale-90 transition-transform disabled:opacity-30 ${(picked ? chosen : on) ? "bg-primary text-primary-foreground" : "bg-surface border border-border"}`}>{e.episode_number}{done > 0.02 && !on && <span className="absolute left-0 bottom-0 h-1 bg-primary" style={{ width: `${done * 100}%` }} />}</button>;
                  return (
                    <button key={e.id} disabled={off} aria-current={on || undefined} aria-pressed={picked ? chosen : undefined} onClick={() => pick(e)} className={`w-full grid grid-cols-[132px_minmax(0,1fr)_auto] items-center gap-4 py-3 text-left border-b border-border active:scale-[.98] transition-transform disabled:opacity-35`}>
                      <span className={`relative block aspect-video rounded-[16px] overflow-hidden ${on || chosen ? "ring-[3px] ring-primary" : ""}`}><Img src={e.thumbnail_url || cover} className="w-full h-full object-cover" />{done > 0.02 && <span className="absolute inset-x-0 bottom-0 h-1 bg-foreground/30"><span className="block h-full bg-primary" style={{ width: `${done * 100}%` }} /></span>}</span>
                      <span className="min-w-0"><span className={`block font-display font-extrabold text-[17px] leading-tight ${on ? "text-primary" : ""}`}>Épisode {e.episode_number}</span>{e.title && e.title !== `Épisode ${e.episode_number}` && <span className="mt-1 text-[14px] leading-snug line-clamp-2 text-foreground/80">{e.title}</span>}<span className="mt-1 flex items-center gap-3 text-[13px] font-medium text-muted-foreground">{on ? "En lecture" : minutes(e)}{e.comments_count > 0 && <span className="inline-flex items-center gap-1"><MessageCircle className="w-3.5 h-3.5" />{e.comments_count}</span>}</span></span>
                      {picked && <span className={`w-7 h-7 rounded-full grid place-items-center border-2 ${chosen ? "bg-primary border-primary text-primary-foreground" : "border-border"}`}>{chosen && <Check className="w-4 h-4" strokeWidth={3} />}</span>}
                    </button>
                  );
                })}
              </motion.div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {!!picked?.size && (
          <motion.div initial={{ y: 120 }} animate={{ y: 0 }} exit={{ y: 120 }} transition={{ type: "spring", stiffness: 300, damping: 30 }} className="fixed inset-x-4 z-50" style={{ bottom: "calc(env(safe-area-inset-bottom,0px) + 16px)" }}>
            <button onClick={() => void downloadPicked()} className={`${cta} shadow-card`}><CloudDownload className="w-6 h-6" />Télécharger {picked.size} épisode{picked.size > 1 ? "s" : ""}</button>
          </motion.div>
        )}
      </AnimatePresence>

      <Drawer open={sheet} onOpenChange={setSheet} shouldScaleBackground={false}>
        <DrawerContent className="z-[70] bg-surface rounded-t-[32px] px-5" style={{ paddingBottom: "calc(env(safe-area-inset-bottom,0px) + 24px)" }}>
          <DrawerTitle className="mt-5 font-display font-black text-[26px] tracking-[-.6px]">Langue et serveur</DrawerTitle>
          <DrawerDescription className="mt-1 text-[14.5px]">La vidéo rame ? Essaie un autre serveur.</DrawerDescription>
          {!!anime?.languages_available?.length && <div className="mt-6 grid grid-cols-2 gap-2.5">{anime.languages_available.map((l) => <button key={l} aria-pressed={lang === l} onClick={() => void switchLanguage(l)} className={`h-14 rounded-2xl font-extrabold text-[17px] transition-colors ${lang === l ? "bg-primary text-primary-foreground" : "bg-background border border-border"}`}>{l}</button>)}</div>}
          {notice && <p role="status" className="mt-3 text-[14.5px] font-semibold">{notice}</p>}
          <div className="mt-6 max-h-[38dvh] overflow-y-auto">{options.map((o) => <button key={o.value} aria-pressed={o.value === key} onClick={() => { if (o.value !== key) { setServerKey(o.value); setLoading(true); } setSheet(false); }} className="w-full h-14 flex items-center justify-between border-b border-border last:border-0 font-bold text-[16px]">{o.label}{o.value === key && <span className="w-7 h-7 rounded-full bg-primary text-primary-foreground grid place-items-center"><Check className="w-4 h-4" strokeWidth={3} /></span>}</button>)}</div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
