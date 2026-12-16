/**
 * Page « Hors connexion » de l'application Android : copie de la page « Mes téléchargements » du site
 * (src/pages/Telechargements.tsx), avec la même mise en page, les mêmes textes et les mêmes composants.
 * Seules différences : les épisodes sont lus par le module natif, et les liens ouvrent le site.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Toaster as Sonner, toast } from "sonner";
import { motion } from "framer-motion";
import { CloudDownload, Film, HardDrive, HeartHandshake, Layers, Play, RefreshCw, Search, WifiOff, X } from "lucide-react";
import { ServCeyPlayer } from "@/components/player/ServCeyPlayer";
import { DownloadsLibrary, type LibrarySort } from "@/components/downloads/DownloadsLibrary";
import { getCover } from "@/lib/covers";
import { seasonNumberOf } from "@/lib/downloadOrder";
import { DonateCard } from "@/components/donate/DonateCard";
import { fromNative, type OfflineVideo } from "@/lib/offlineDb";
import { nativeFileUrl, nativePlugin, type NativeItem } from "@/lib/nativeDownloads";
import { OfflineAdSlot, OfflineBottomNav, OfflineFooter, OfflineNavbar, SITE, SiteLink } from "./OfflineChrome";

/* eslint-disable @typescript-eslint/no-explicit-any */
const nat = (): any => (window as any).MagiNative;

function fmtSize(bytes: number): string {
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(1)} Go`;
  if (bytes >= 1_000_000) return `${Math.round(bytes / 1_000_000)} Mo`;
  return `${Math.round(bytes / 1024)} Ko`;
}

const LAST_KEY = "magi_off_last";
const SORTS: { id: LibrarySort; label: string }[] = [
  { id: "recent", label: "Récents" },
  { id: "az", label: "A → Z" },
  { id: "size", label: "Taille" },
];

const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function fmtTime(t: number): string {
  const m = Math.floor(t / 60);
  return `${m}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
}

/** Position de reprise enregistrée par le lecteur (0 = pas commencé). */
function positionOf(episodeId: number): number {
  try {
    const v = parseFloat(localStorage.getItem(`servcey:pos:offline-${episodeId}`) ?? "");
    return isFinite(v) && v > 10 ? v : 0;
  } catch {
    return 0;
  }
}

/** Vrai connexion internet ? (navigator.onLine se trompe sur un Wi-Fi sans accès, d'où ce petit test.) */
async function probe(): Promise<boolean> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 4000);
  try {
    await fetch(`${SITE}favicon.ico?_=${Date.now()}`, { mode: "no-cors", cache: "no-store", signal: ctrl.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

/** Épisodes terminés, lus par le module natif (MagiNative d'abord, plugin Capacitor en secours). */
async function readItems(): Promise<NativeItem[]> {
  const n = nat();
  if (n?.list) return JSON.parse(n.list()) as NativeItem[];
  const c = (window as any).Capacitor;
  const plugin = c?.Plugins?.MagiDownloader ?? c?.registerPlugin?.("MagiDownloader");
  if (plugin) {
    const r = await plugin.list();
    return ((r.items ?? []) as NativeItem[]).filter((i) => i.status === "done" && i.path);
  }
  throw new Error("module natif indisponible");
}

export function OfflineApp() {
  // null = lecture en cours (squelette affiché plutôt qu'un faux « Aucun téléchargement »)
  const [videos, setVideos] = useState<OfflineVideo[] | null>(null);
  const [playing, setPlaying] = useState<OfflineVideo | null>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<LibrarySort>("recent");
  const [checking, setChecking] = useState(false);
  const [backOnline, setBackOnline] = useState(false);
  const [positionsTick, setPositionsTick] = useState(0);
  const playerRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (attempt = 0): Promise<void> => {
    try {
      const items = await readItems();
      setVideos(
        items
          .filter((i) => i.status === "done" && i.path)
          .map(fromNative)
          .sort((a, b) => b.downloadedAt - a.downloadedAt),
      );
    } catch (e) {
      // Le module natif peut mettre un instant à être prêt au démarrage de la page.
      if (attempt < 8) {
        setTimeout(() => void load(attempt + 1), 400);
        return;
      }
      console.error("Lecture des téléchargements impossible :", e);
      setVideos([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Retour de la connexion : on revient sur le site, SAUF pendant une lecture (on ne coupe jamais un épisode).
  const playingRef = useRef(false);
  playingRef.current = !!playing;
  const reconnected = useCallback(() => {
    if (playingRef.current) setBackOnline(true);
    else location.href = SITE;
  }, []);

  const recheck = useCallback(async () => {
    setChecking(true);
    const ok = await probe();
    setChecking(false);
    if (ok) reconnected();
    else toast.error("Toujours pas de connexion.");
  }, [reconnected]);

  useEffect(() => {
    const on = () => void probe().then((ok) => ok && reconnected());
    window.addEventListener("online", on);
    // Test silencieux toutes les 8 s : un Wi-Fi sans accès ne déclenche aucun événement « online ».
    const id = setInterval(() => void probe().then((ok) => ok && reconnected()), 8000);
    return () => {
      window.removeEventListener("online", on);
      clearInterval(id);
    };
  }, [reconnected]);

  const play = (video: OfflineVideo) => {
    setPlaying(video);
    try {
      localStorage.setItem(LAST_KEY, String(video.episodeId));
    } catch {
      /* ignoré */
    }
    requestAnimationFrame(() => playerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  // Bouton retour d'Android : ferme le lecteur au lieu de quitter la page (une seule entrée d'historique).
  const isPlaying = !!playing;
  useEffect(() => {
    if (!isPlaying) return;
    history.pushState({ p: 1 }, "");
    const onPop = () => setPlaying(null);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [isPlaying]);

  const closePlayer = () => {
    setPlaying(null);
    setPositionsTick((n) => n + 1);
    try {
      history.back();
    } catch {
      /* ignoré */
    }
  };

  const removeMany = async (ids: number[]) => {
    try {
      for (const id of ids) {
        // Sur cette page, le pont Capacitor n'existe pas : on passe par MagiNative (module natif) d'abord
        if (typeof nat()?.remove === "function") nat().remove(id);
        else await nativePlugin().remove({ episodeId: id });
        if (playing?.episodeId === id) setPlaying(null);
      }
      toast.success(ids.length > 1 ? `${ids.length} épisodes supprimés` : "Épisode supprimé");
    } catch {
      toast.error("Suppression impossible pour le moment.");
    }
    await load();
  };

  const list = videos ?? [];
  const totalSize = list.reduce((acc, v) => acc + v.size, 0);
  const animeCount = new Set(list.map((v) => v.animeId)).size;

  // Épisode suivant téléchargé (même animé et même langue, dans l'ordre saison puis épisode)
  const next = useMemo(() => {
    if (!playing) return null;
    const same = list
      .filter((v) => v.animeId === playing.animeId && v.language === playing.language)
      .sort((a, b) => seasonNumberOf(a.seasonLabel) - seasonNumberOf(b.seasonLabel) || a.episodeNumber - b.episodeNumber);
    const i = same.findIndex((v) => v.episodeId === playing.episodeId);
    return i >= 0 ? (same[i + 1] ?? null) : null;
  }, [list, playing]);

  // « Reprendre » : le dernier épisode regardé, s'il est encore là
  const resume = useMemo(() => {
    try {
      const id = parseInt(localStorage.getItem(LAST_KEY) ?? "", 10);
      return list.find((v) => v.episodeId === id) ?? null;
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, playing, positionsTick]);

  const positions = useMemo(() => {
    const out: Record<number, number> = {};
    for (const v of list) {
      const p = positionOf(v.episodeId);
      if (p) out[v.episodeId] = p;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, playing, positionsTick]);

  const q = norm(query.trim());
  const shown = q ? list.filter((v) => norm(v.animeTitle).includes(q)) : list;

  const chip = "inline-flex items-center gap-1.5 rounded-full bg-surface border border-border-subtle px-3 py-1.5 text-xs font-semibold";

  return (
    <>
      <motion.div
        initial={false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="min-h-screen bg-background"
      >
        <OfflineNavbar />

        <div className="pt-20 pb-10 mx-auto max-w-5xl px-4 md:px-6">
          {/* État de la connexion */}
          <div
            className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 ${
              backOnline ? "border-primary/50 bg-primary/10" : "border-amber-500/40 bg-amber-500/10"
            }`}
          >
            <span className="relative shrink-0 w-10 h-10 rounded-xl bg-background/60 flex items-center justify-center">
              {!backOnline && <span className="absolute inset-0 rounded-xl bg-amber-500/30 animate-ping" />}
              <WifiOff className={`relative w-5 h-5 ${backOnline ? "text-primary" : "text-amber-400"}`} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display font-bold text-sm">
                {backOnline ? "La connexion est revenue" : "Tu es hors connexion"}
              </p>
              <p className="text-xs text-muted-foreground">
                {backOnline
                  ? "Termine ton épisode, puis retourne sur le site."
                  : "Tes épisodes téléchargés restent disponibles. On te ramène sur le site dès que le réseau revient."}
              </p>
            </div>
            <button
              onClick={() => (backOnline ? (location.href = SITE) : void recheck())}
              disabled={checking}
              className="shrink-0 inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-primary text-primary-foreground text-sm font-bold disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? "animate-spin" : ""}`} />
              {backOnline ? "Retourner" : "Réessayer"}
            </button>
          </div>

          <div className="mt-6 flex items-center justify-between gap-3">
            <h1 className="font-display font-extrabold text-2xl md:text-3xl">Mes Téléchargements</h1>
          </div>
          {list.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              <span className={chip}>
                <Layers className="w-3.5 h-3.5 text-primary" /> {animeCount} animé{animeCount > 1 ? "s" : ""}
              </span>
              <span className={chip}>
                <Film className="w-3.5 h-3.5 text-primary" /> {list.length} épisode{list.length > 1 ? "s" : ""}
              </span>
              <span className={chip}>
                <HardDrive className="w-3.5 h-3.5 text-primary" /> {fmtSize(totalSize)}
              </span>
            </div>
          )}

          {/* Lecteur hors ligne */}
          {playing?.filePath && (
            <div ref={playerRef} className="mt-6 scroll-mt-20">
              <div className="relative w-full aspect-video bg-background rounded-2xl overflow-hidden ring-1 ring-border">
                <ServCeyPlayer
                  key={`offline-${playing.episodeId}`}
                  src={nativeFileUrl(playing.filePath)}
                  title={playing.animeTitle}
                  subtitle={`${playing.seasonLabel} — Épisode ${playing.episodeNumber} · ${playing.language}`}
                  storageKey={`offline-${playing.episodeId}`}
                  hasNext={!!next}
                  onNext={next ? () => play(next) : undefined}
                />
              </div>
              <div className="mt-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-body font-semibold text-sm truncate">
                    {playing.animeTitle} — Épisode {playing.episodeNumber}
                  </p>
                  {next && (
                    <button onClick={() => play(next)} className="mt-0.5 text-xs font-semibold text-primary">
                      Suivant : épisode {next.episodeNumber} →
                    </button>
                  )}
                </div>
                <button
                  onClick={closePlayer}
                  className="shrink-0 inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-surface border border-border-subtle text-sm font-semibold hover:bg-surface-2 transition-colors"
                >
                  <X className="w-4 h-4" />
                  Fermer
                </button>
              </div>
            </div>
          )}

          {/* Reprendre là où tu t'es arrêté */}
          {!playing && resume && (
            <button
              onClick={() => play(resume)}
              className="mt-6 w-full flex items-center gap-3 rounded-2xl border border-primary/40 bg-primary/10 p-2.5 text-left hover:bg-primary/15 transition-colors"
            >
              <span className="relative shrink-0 w-28 aspect-video rounded-xl overflow-hidden bg-foreground/5">
                {(getCover(resume.animeId) ?? resume.thumbnailUrl) && (
                  <img
                    src={(getCover(resume.animeId) ?? resume.thumbnailUrl)!}
                    alt=""
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                )}
                <span className="absolute inset-0 m-auto w-9 h-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                  <Play className="w-4 h-4 fill-current" />
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-bold uppercase tracking-wide text-primary">Reprendre</span>
                <span className="block font-display font-bold text-sm truncate">{resume.animeTitle}</span>
                <span className="block text-xs text-muted-foreground">
                  Épisode {resume.episodeNumber} · {resume.language}
                  {positions[resume.episodeId] ? ` · reprise à ${fmtTime(positions[resume.episodeId])}` : ""}
                </span>
              </span>
            </button>
          )}

          {/* Recherche et tri */}
          {list.length > 3 && (
            <div className="mt-6">
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Chercher dans mes téléchargements"
                  className="w-full bg-surface border border-border-subtle rounded-full pl-11 pr-11 py-2.5 text-sm font-body focus:outline-none focus:border-primary"
                />
                {query && (
                  <button
                    onClick={() => setQuery("")}
                    aria-label="Effacer"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:bg-surface-2"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="mt-3 flex items-center gap-2">
                {SORTS.map((o) => (
                  <button
                    key={o.id}
                    onClick={() => setSort(o.id)}
                    className={`h-8 px-3.5 rounded-full text-xs font-bold border transition-colors ${
                      sort === o.id
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-surface border-border-subtle text-muted-foreground"
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Bibliothèque hors ligne */}
          <section className="mt-6">
            {videos === null ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3" aria-busy>
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="rounded-2xl overflow-hidden bg-surface border border-border-subtle animate-pulse">
                    <div className="aspect-video bg-foreground/5" />
                    <div className="p-2.5 space-y-2">
                      <div className="h-3 w-4/5 rounded bg-foreground/10" />
                      <div className="h-2.5 w-1/2 rounded bg-foreground/5" />
                    </div>
                  </div>
                ))}
              </div>
            ) : videos.length === 0 ? (
              <div className="mt-2 flex flex-col items-center text-center rounded-3xl border border-dashed border-border-subtle bg-surface/50 px-6 py-14">
                <div className="w-16 h-16 rounded-full bg-primary/15 text-primary flex items-center justify-center">
                  <CloudDownload className="w-8 h-8" />
                </div>
                <h2 className="mt-4 font-display font-bold text-lg">Aucun téléchargement</h2>
                <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                  Sur la page d'un épisode, touche « Hors ligne » pour le garder dans l'application et le regarder sans
                  internet.
                </p>
                <SiteLink
                  to="/catalogue"
                  className="mt-5 inline-flex items-center justify-center rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-dim"
                >
                  Parcourir le catalogue
                </SiteLink>
              </div>
            ) : shown.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">Aucun téléchargement pour « {query} ».</p>
            ) : (
              <DownloadsLibrary
                videos={shown}
                playingId={playing?.episodeId}
                onPlay={play}
                onDelete={removeMany}
                sort={sort}
                positions={positions}
              />
            )}
          </section>

          {/* Soutien et pub : sous la bibliothèque, pour que tes épisodes passent en premier */}
          <OfflineAdSlot className="mt-10" />
          <DonateCard compact className="mt-4" />
          <SiteLink
            to="/don"
            className="mt-4 flex items-center gap-3 rounded-2xl border border-primary/40 bg-primary/10 p-3.5 hover:bg-primary/15 transition-colors"
          >
            <span className="shrink-0 w-11 h-11 rounded-xl bg-primary text-primary-foreground flex items-center justify-center">
              <HeartHandshake className="w-5 h-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display font-bold text-sm">Soutiens Magi-Stream</span>
              <span className="block text-xs text-muted-foreground">
                Ton don garde le service gratuit, avec plus d'animés et des serveurs rapides.
              </span>
            </span>
          </SiteLink>
        </div>

        <OfflineFooter />
      </motion.div>

      {/* Même enveloppe que le site (pb-20 sur mobile pour laisser la place à la navigation du bas) */}
      <div className="pb-20 md:pb-0" aria-hidden />
      <OfflineBottomNav />
      <Sonner
        className="toaster group"
        toastOptions={{
          classNames: {
            toast:
              "group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg",
            description: "group-[.toast]:text-muted-foreground",
            actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
            cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
          },
        }}
      />
    </>
  );
}
