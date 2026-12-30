import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipForward,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { keepAwake, leaveTv, toggleTv, useTv } from "../lib/tv";


interface Props {
  src: string;
  title?: string;
  /** Image floutée affichée pendant le chargement. */
  poster?: string;
  subtitle?: string;
  /** Clé pour retenir la position de lecture (ex. l'id de l'épisode). */
  storageKey?: string;
  /** Appelé quand la vidéo est prête à être lue (pour masquer le chargement de la page). */
  onReady?: () => void;
  /** Passe à l'épisode suivant (bouton + lecture automatique à la fin). */
  onNext?: () => void;
  hasNext?: boolean;
  /** Reprendre à la position retenue (par défaut oui). */
  resume?: boolean;
  /** Secondes à reculer par rapport à la position retenue en reprenant. */
  resumeRewind?: number;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const HIDE_AFTER_MS = 2800;
const AUTONEXT_SECONDS = 6;

function fmt(t: number): string {
  if (!isFinite(t) || t < 0) t = 0;
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60);
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return `${h > 0 ? `${h}:` : ""}${mm}:${String(s).padStart(2, "0")}`;
}

function readNumber(key: string, fallback: number): number {
  try {
    const v = parseFloat(localStorage.getItem(key) ?? "");
    return isFinite(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

function writeValue(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* stockage indisponible : on ignore */
  }
}

export function ServCeyPlayer({
  src,
  title,
  poster,
  subtitle,
  storageKey,
  onReady,
  onNext,
  hasNext = false,
  resume = true,
  resumeRewind = 0,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<number | null>(null);
  const lastTap = useRef<{ t: number; x: number }>({ t: 0, x: 0 });
  const tapTimer = useRef<number | null>(null);
  const dragging = useRef(false);
  const lastSave = useRef(0);

  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(() => Math.min(1, Math.max(0, readNumber("servcey:volume", 1))));
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(() => readNumber("servcey:speed", 1));
  const [menuOpen, setMenuOpen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [waiting, setWaiting] = useState(true);
  const [error, setError] = useState(false);
  const tv = useTv((s) => s.on);
  const [hoverTime, setHoverTime] = useState<{ x: number; t: number } | null>(null);
  const [flash, setFlash] = useState<{ side: "left" | "right"; id: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [errorInfo, setErrorInfo] = useState<string | null>(null);
  const autoRetries = useRef(0);
  const retryTimer = useRef<number | undefined>(undefined);

  const posKey = storageKey ? `servcey:pos:${storageKey}` : null;

  /* ── affichage / masquage des contrôles ─────────────────────────────── */
  const revealControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      const v = videoRef.current;
      if (v && !v.paused && !dragging.current) {
        setControlsVisible(false);
        setMenuOpen(false);
      }
    }, HIDE_AFTER_MS);
  }, []);

  useEffect(() => () => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    if (tapTimer.current) window.clearTimeout(tapTimer.current);
  }, []);

  const showNotice = useCallback((text: string) => {
    setNotice(text);
    window.setTimeout(() => setNotice((n) => (n === text ? null : n)), 2200);
  }, []);

  /* ── actions ────────────────────────────────────────────────────────── */
  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused || v.ended) {
      v.play().catch(() => setError(true));
    } else {
      v.pause();
    }
  }, []);

  const seekBy = useCallback((delta: number) => {
    const v = videoRef.current;
    if (!v || !isFinite(v.duration)) return;
    v.currentTime = Math.min(Math.max(0, v.currentTime + delta), v.duration);
  }, []);

  const seekTo = useCallback((t: number) => {
    const v = videoRef.current;
    if (!v || !isFinite(v.duration)) return;
    v.currentTime = Math.min(Math.max(0, t), v.duration);
    setCurrent(v.currentTime);
  }, []);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  }, []);

  const changeVolume = useCallback((val: number) => {
    const v = videoRef.current;
    if (!v) return;
    const clamped = Math.min(1, Math.max(0, val));
    v.volume = clamped;
    v.muted = clamped === 0;
    setVolume(clamped);
    setMuted(v.muted);
    writeValue("servcey:volume", String(clamped));
  }, []);

  const changeSpeed = useCallback((s: number) => {
    const v = videoRef.current;
    if (v) v.playbackRate = s;
    setSpeed(s);
    setMenuOpen(false);
    writeValue("servcey:speed", String(s));
    showNotice(`Vitesse ×${s}`);
  }, [showNotice]);

  useEffect(() => {
    const back = (e: KeyboardEvent) => { if (e.key === "Escape") leaveTv(); };
    window.addEventListener("keydown", back);
    return () => window.removeEventListener("keydown", back);
  }, []);
  // L'écran du téléphone reste allumé pendant la lecture.
  useEffect(() => { keepAwake(playing); return () => keepAwake(false); }, [playing]);

  /* ── événements de la vidéo ─────────────────────────────────────────── */
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = volume;
    v.playbackRate = speed;

    const onLoaded = () => {
      setDuration(v.duration || 0);
      setWaiting(false);
      onReady?.();
      if (posKey && resume) {
        const saved = readNumber(posKey, 0);
        if (saved > 10 && v.duration && saved < v.duration * 0.95) {
          const start = Math.max(0, saved - resumeRewind);
          v.currentTime = start;
          showNotice(`Reprise à ${fmt(start)}`);
        }
      }
    };
    const onTime = () => {
      setCurrent(v.currentTime);
      if (v.buffered.length) setBuffered(v.buffered.end(v.buffered.length - 1));
      if (posKey && Date.now() - lastSave.current > 4000) {
        lastSave.current = Date.now();
        writeValue(posKey, String(v.currentTime));
      }
    };
    const onPlay = () => { setPlaying(true); setCountdown(null); revealControls(); };
    const onPause = () => { if (posKey) writeValue(posKey, String(v.currentTime)); setPlaying(false); setControlsVisible(true); };
    const onWaiting = () => setWaiting(true);
    const onCanPlay = () => setWaiting(false);
    const onErr = () => {
      // Serveur qui se réveille (hébergeur gratuit) ou Telegram lent : 4 réessais automatiques, de plus en plus espacés.
      if (!navigator.onLine && !src.includes("_capacitor_file_") && !src.startsWith("blob:") && !src.startsWith("data:")) { setError(true); setWaiting(false); onReady?.(); return; }
      const RETRY_DELAYS = [2500, 6000, 10000, 15000];
      if (autoRetries.current < RETRY_DELAYS.length) {
        const delay = RETRY_DELAYS[autoRetries.current];
        autoRetries.current += 1;
        setWaiting(true);
        retryTimer.current = window.setTimeout(() => setRetryKey((k) => k + 1), delay);
        return;
      }
      setError(true);
      setWaiting(false);
      onReady?.();

      // Pourquoi ça a échoué ? Le navigateur donne un code, et on interroge le serveur pour voir ce qu'il répond.
      const MEDIA_CODES: Record<number, string> = {
        1: "chargement annulé",
        2: "erreur réseau pendant le chargement",
        3: "vidéo illisible (décodage)",
        4: "format ou source non pris en charge",
      };
      const me = v.error;
      const mediaWhy = me ? `${MEDIA_CODES[me.code] ?? "cause inconnue"} (code ${me.code})` : "cause inconnue";
      let host = "";
      try { host = new URL(src, window.location.href).host; } catch { /* adresse relative */ }
      const ctrl = new AbortController();
      const killer = window.setTimeout(() => ctrl.abort(), 15000);
      fetch(src, { headers: { Range: "bytes=0-0" }, signal: ctrl.signal })
        .then(async (r) => {
          window.clearTimeout(killer);
          if (r.ok) {
            setErrorInfo(`Le serveur répond (HTTP ${r.status}, ${r.headers.get("content-type") ?? "type inconnu"}) mais la lecture a échoué : ${mediaWhy}.`);
            return;
          }
          let detail = "";
          try { detail = ((await r.json()) as { detail?: string }).detail ?? ""; } catch { /* pas de JSON */ }
          setErrorInfo(`Erreur ${r.status}${detail ? ` — ${detail}` : ""}`);
        })
        .catch((e: unknown) => {
          window.clearTimeout(killer);
          const offline = typeof navigator !== "undefined" && navigator.onLine === false;
          setErrorInfo(
            (e as { name?: string })?.name === "AbortError"
              ? `Le serveur ${host} met plus de 15 s à répondre (Telegram lent ?). Lecteur : ${mediaWhy}.`
              : `Serveur ${host} injoignable depuis cet appareil${offline ? " (appareil hors ligne)" : ""}. Lecteur : ${mediaWhy}.`,
          );
        });
    };
    const onEnd = () => {
      setPlaying(false);
      setControlsVisible(true);
      if (posKey) writeValue(posKey, "0");
      if (hasNext && onNext) setCountdown(AUTONEXT_SECONDS);
    };
    const onDuration = () => setDuration(v.duration || 0);

    v.addEventListener("loadedmetadata", onLoaded);
    v.addEventListener("durationchange", onDuration);
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("progress", onTime);
    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPause);
    v.addEventListener("waiting", onWaiting);
    v.addEventListener("canplay", onCanPlay);
    v.addEventListener("playing", onCanPlay);
    v.addEventListener("error", onErr);
    v.addEventListener("ended", onEnd);
    return () => {
      if (retryTimer.current) window.clearTimeout(retryTimer.current);
      if (posKey && v.currentTime > 0 && !v.ended) writeValue(posKey, String(v.currentTime));
      v.removeEventListener("loadedmetadata", onLoaded);
      v.removeEventListener("durationchange", onDuration);
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("progress", onTime);
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
      v.removeEventListener("waiting", onWaiting);
      v.removeEventListener("canplay", onCanPlay);
      v.removeEventListener("playing", onCanPlay);
      v.removeEventListener("error", onErr);
      v.removeEventListener("ended", onEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, retryKey, posKey, hasNext]);

  /* ── compte à rebours « épisode suivant » ───────────────────────────── */
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      onNext?.();
      return;
    }
    const id = window.setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [countdown, onNext]);

  /* ── clavier ────────────────────────────────────────────────────────── */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = wrapRef.current;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (!el || tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement | null)?.isContentEditable) return;
      const inside = el.contains(document.activeElement) || el.matches(":hover") || document.fullscreenElement === el;
      if (!inside) return;
      switch (e.key) {
        case " ":
        case "k": e.preventDefault(); togglePlay(); break;
        case "ArrowLeft": e.preventDefault(); seekBy(-5); break;
        case "ArrowRight": e.preventDefault(); seekBy(5); break;
        case "j": seekBy(-10); break;
        case "l": seekBy(10); break;
        case "ArrowUp": e.preventDefault(); changeVolume((videoRef.current?.volume ?? 1) + 0.1); break;
        case "ArrowDown": e.preventDefault(); changeVolume((videoRef.current?.volume ?? 1) - 0.1); break;
        case "m": toggleMute(); break;
        case "f": toggleTv(); break;
        default: return;
      }
      revealControls();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay, seekBy, changeVolume, toggleMute, revealControls]);

  /* ── barre de progression (souris + tactile) ────────────────────────── */
  const timeFromPointer = (clientX: number, clientY: number): number => {
    const bar = barRef.current;
    if (!bar || !duration) return 0;
    const rect = bar.getBoundingClientRect();
    // cadre tourné à 90° : la barre est verticale à l'écran
    const part = rect.height > rect.width ? (clientY - rect.top) / rect.height : (clientX - rect.left) / rect.width;
    return Math.min(1, Math.max(0, part)) * duration;
  };

  const onBarDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    dragging.current = true;
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    seekTo(timeFromPointer(e.clientX, e.clientY));
  };
  const onBarMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    const t = timeFromPointer(e.clientX, e.clientY);
    setHoverTime({ x: duration ? (t / duration) * 100 : 0, t });
    seekTo(t);
  };
  const onBarUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    dragging.current = false;
    setHoverTime(null);
    revealControls();
  };

  /* ── zone vidéo : clic, double-clic / double tape ───────────────────── */
  const onSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const turned = useTv.getState().rotated && window.innerHeight > window.innerWidth;
    const width = turned ? rect.height : rect.width;
    const x = turned ? e.clientY - rect.top : e.clientX - rect.left;
    const now = Date.now();
    const isDouble = now - lastTap.current.t < 300 && Math.abs(x - lastTap.current.x) < 60;
    lastTap.current = { t: now, x };

    if (isDouble) {
      if (tapTimer.current) window.clearTimeout(tapTimer.current);
      const third = width / 3;
      if (x < third) { seekBy(-10); setFlash({ side: "left", id: now }); }
      else if (x > third * 2) { seekBy(10); setFlash({ side: "right", id: now }); }
      else toggleTv();
      revealControls();
      return;
    }
    if (tapTimer.current) window.clearTimeout(tapTimer.current);
    tapTimer.current = window.setTimeout(() => {
      if (menuOpen) { setMenuOpen(false); return; }
      const coarse = window.matchMedia?.("(pointer: coarse)").matches;
      if (coarse && !controlsVisible) revealControls();   // mobile : un tap affiche les contrôles
      else if (coarse) { if (playing) setControlsVisible(false); }
      else { togglePlay(); revealControls(); }
    }, 220);
  };

  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 600);
    return () => window.clearTimeout(id);
  }, [flash]);

  const pct = duration ? (current / duration) * 100 : 0;
  const bufPct = duration ? (buffered / duration) * 100 : 0;
  const show = controlsVisible || !playing || menuOpen;

  return (
    <div
      ref={wrapRef}
      tabIndex={0}
      onMouseMove={revealControls}
      className={cn("magi-player relative w-full h-full bg-black text-white select-none overflow-hidden outline-hidden", !show && playing && "cursor-none")}
    >
      {/* L'image vide évite le gros logo gris qu'Android affiche avant la vidéo. */}
      <video key={`${src}-${retryKey}`} ref={videoRef} src={src} autoPlay playsInline preload="metadata" poster={BLANK} className="absolute inset-0 w-full h-full object-contain bg-black" />
      <AnimatePresence>
        {poster && current === 0 && !playing && !error && <motion.img key="cover" src={poster} alt="" referrerPolicy="no-referrer" initial={{ opacity: 0 }} animate={{ opacity: 0.55 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }} className="pointer-events-none absolute inset-0 w-full h-full object-cover" />}
      </AnimatePresence>

      {/* Surface cliquable */}
      <div className="absolute inset-0" onClick={onSurfaceClick} />

      {/* Indicateur de double tape */}
      {flash && (
        <div
          key={flash.id}
          className={cn(
            "pointer-events-none absolute top-0 bottom-0 w-1/3 flex items-center justify-center animate-fade-in",
            flash.side === "left" ? "left-0 rounded-r-[100%]" : "right-0 rounded-l-[100%]",
            "bg-white/10",
          )}
        >
          <div className="flex flex-col items-center text-white font-body text-sm font-semibold gap-1">
            {flash.side === "left" ? <RotateCcw className="w-7 h-7" /> : <RotateCw className="w-7 h-7" />}
            10 s
          </div>
        </div>
      )}

      {/* Commandes centrales */}
      {!error && countdown === null && (
        <div className={cn("pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity duration-300", tv ? "gap-16" : "gap-9", show || waiting ? "opacity-100" : "opacity-0")}>
          <RoundBtn label="Reculer de 10 secondes" on={show && duration > 0} onClick={() => { seekBy(-10); revealControls(); }}><RotateCcw className={tv ? "w-9 h-9" : "w-7 h-7"} /></RoundBtn>
          <button type="button" aria-label={playing ? "Pause" : "Lire"} onClick={(e) => { e.stopPropagation(); togglePlay(); revealControls(); }} className={cn("relative grid place-items-center rounded-full bg-primary text-primary-foreground active:scale-90 transition-transform", tv ? "w-24 h-24" : "w-[68px] h-[68px]", show ? "pointer-events-auto" : "pointer-events-none")}>
            {waiting ? <Loader2 className={cn("animate-spin", tv ? "w-11 h-11" : "w-8 h-8")} /> : (
              <motion.span key={playing ? "pause" : "play"} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.16 }}>{playing ? <Pause className={tv ? "w-11 h-11" : "w-8 h-8"} fill="currentColor" /> : <Play className={cn("ml-1", tv ? "w-11 h-11" : "w-8 h-8")} fill="currentColor" />}</motion.span>
            )}
          </button>
          <RoundBtn label="Avancer de 10 secondes" on={show && duration > 0} onClick={() => { seekBy(10); revealControls(); }}><RotateCw className={tv ? "w-9 h-9" : "w-7 h-7"} /></RoundBtn>
        </div>
      )}

      {/* Message court (reprise, vitesse...) */}
      {notice && (
        <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 rounded-full bg-black/75 backdrop-blur px-4 py-1.5 text-xs font-body font-semibold text-white">
          {notice}
        </div>
      )}

      {/* Erreur */}
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 text-center px-6">
          <AlertTriangle className="w-10 h-10 text-primary" />
          <p className="text-white font-body text-sm max-w-xs">
            {navigator.onLine ? "Cette vidéo ne peut pas être lue pour le moment. Essaie un autre serveur ou réessaie." : "Oups, pas de connexion internet. Reconnecte-toi ou retrouve tes épisodes dans Hors ligne."}
          </p>
          {errorInfo && <p className="text-white/50 font-body text-xs max-w-xs">{errorInfo}</p>}
          <button
            onClick={() => { autoRetries.current = 0; setErrorInfo(null); setError(false); setWaiting(true); setRetryKey((k) => k + 1); }}
            className="px-5 py-2 rounded-lg bg-primary text-primary-foreground font-body font-semibold text-sm"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* Épisode suivant */}
      {countdown !== null && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/80 text-center px-6">
          <p className="text-white/70 font-body text-sm">Épisode suivant dans</p>
          <p className="text-primary font-display font-bold text-6xl leading-none">{countdown}</p>
          <div className="flex gap-3">
            <button
              onClick={() => { setCountdown(null); onNext?.(); }}
              className="px-5 py-2 rounded-lg bg-primary text-primary-foreground font-body font-semibold text-sm"
            >
              Lire maintenant
            </button>
            <button
              onClick={() => setCountdown(null)}
              className="px-5 py-2 rounded-lg bg-white/10 text-white font-body font-semibold text-sm hover:bg-white/20"
            >
              Annuler
            </button>
          </div>
        </div>
      )}

      {/* Barre du haut : le titre n'apparaît qu'en plein écran, la page l'affiche déjà sinon. */}
      <div className={cn("pointer-events-none absolute top-0 inset-x-0 bg-linear-to-b from-black/80 to-transparent transition-opacity duration-300 flex items-start gap-3", tv ? "px-8 pt-6 pb-16" : "px-3 pt-2 pb-8", show ? "opacity-100" : "opacity-0")}>
        <div className="min-w-0 flex-1">{tv && <>{title && <p className="truncate font-display font-black text-[22px] leading-tight">{title}</p>}{subtitle && <p className="mt-0.5 truncate text-white/75 text-[15px] font-medium">{subtitle}</p>}</>}</div>
        <span className="shrink-0 rounded-full border border-white/35 px-2.5 py-1 text-[11px] font-bold leading-none">Player 3.0</span>
      </div>

      {/* Barre du bas */}
      <div onClick={(e) => e.stopPropagation()} className={cn("absolute bottom-0 inset-x-0 bg-linear-to-t from-black/90 via-black/45 to-transparent transition-opacity duration-300", tv ? "px-8 pb-5 pt-16" : "px-3 pb-1 pt-10", show ? "opacity-100" : "opacity-0 pointer-events-none")}>
        <div className="flex items-center">
          <span className={cn("flex-1 font-semibold tabular-nums whitespace-nowrap", tv ? "text-[16px]" : "text-[13px]")}>{fmt(current)} <span className="text-white/60">/ {fmt(duration)}</span></span>
          <div className="relative">
            <button onClick={() => setMenuOpen((o) => !o)} aria-label="Vitesse de lecture" aria-expanded={menuOpen} className={cn("h-11 min-w-11 px-2 font-extrabold text-[14px]", speed !== 1 && "text-primary")}>×{speed}</button>
            <AnimatePresence>
              {menuOpen && (
                <motion.div initial={{ opacity: 0, y: 10, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.95 }} transition={{ duration: 0.16 }} className="absolute bottom-11 -right-24 z-10 flex rounded-full bg-black/90 border border-white/20 p-1">
                  {SPEEDS.map((v) => <button key={v} onClick={() => changeSpeed(v)} className={cn("h-10 min-w-10 px-1.5 rounded-full text-[13px] font-bold", v === speed ? "bg-primary text-primary-foreground" : "text-white")}>×{v}</button>)}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          {hasNext && <IconBtn label="Épisode suivant" onClick={() => onNext?.()}><SkipForward className={tv ? "w-7 h-7" : "w-5 h-5"} fill="currentColor" /></IconBtn>}
          <IconBtn label={tv ? "Quitter le plein écran" : "Plein écran"} onClick={toggleTv}>{tv ? <Minimize className="w-7 h-7" /> : <Maximize className="w-5 h-5" />}</IconBtn>
        </div>
        <div ref={barRef} onPointerDown={onBarDown} onPointerMove={onBarMove} onPointerUp={onBarUp} onPointerCancel={onBarUp} className={cn("relative flex items-center touch-none", tv ? "h-9" : "h-7")} role="slider" aria-label="Position de lecture" aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(current)} aria-valuetext={fmt(current)}>
          <div className={cn("relative w-full rounded-full bg-white/25 transition-[height] duration-200", hoverTime ? "h-2" : "h-1")}>
            <div className="absolute inset-y-0 left-0 rounded-full bg-white/40" style={{ width: `${bufPct}%` }} />
            <div className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${pct}%` }} />
            <div className={cn("absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full bg-primary transition-[width,height] duration-200", hoverTime ? "w-6 h-6" : "w-3.5 h-3.5")} style={{ left: `${pct}%` }} />
          </div>
          {hoverTime && <div className="pointer-events-none absolute bottom-9 -translate-x-1/2 rounded-full bg-primary text-primary-foreground px-3 py-1 text-[13px] font-extrabold tabular-nums" style={{ left: `${Math.min(94, Math.max(6, hoverTime.x))}%` }}>{fmt(hoverTime.t)}</div>}
        </div>
      </div>
    </div>
  );
}

const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

function RoundBtn({ children, label, on, onClick }: { children: React.ReactNode; label: string; on: boolean; onClick: () => void }) {
  return <button type="button" aria-label={label} onClick={(e) => { e.stopPropagation(); onClick(); }} className={cn("w-13 h-13 grid place-items-center rounded-full active:scale-75 transition-all duration-200", on ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none")}>{children}</button>;
}

function IconBtn({ children, label, onClick }: { children: React.ReactNode; label: string; onClick: () => void }) {
  return <button type="button" aria-label={label} onClick={onClick} className="h-11 w-11 grid place-items-center active:scale-90 transition-transform">{children}</button>;
}
