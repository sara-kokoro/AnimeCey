import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { loadVast, ping, type VastAd } from "@/lib/vast";
import { fillRichAdsMacros } from "@/lib/richads";

/* eslint-disable @typescript-eslint/no-explicit-any */
const DEFAULT_WAIT_MS = 7000;
const STALL_MS = 8000; // la pub n'avance plus : on passe à l'épisode

/** Diagnostic : ouvrir le site avec ?addebug=1 affiche pourquoi une pub n'est pas passée. */
function report(reason: string) {
  console.warn("[pre-roll]", reason);
  if (sessionStorage.getItem("addebug")) toast.info(`Pré-roll : ${reason}`, { duration: 15000 });
}
if (typeof window !== "undefined" && window.location.href.includes("addebug")) sessionStorage.setItem("addebug", "1");

/**
 * Pub vidéo VAST affichée avant l'épisode (site et application).
 * Si la pub ne charge pas à temps ou échoue, elle disparaît et l'épisode démarre.
 */
export function VastPreroll({
  url,
  onDone,
  maxWaitMs = DEFAULT_WAIT_MS,
}: {
  url: string;
  onDone: () => void;
  maxWaitMs?: number;
}) {
  const [ad, setAd] = useState<VastAd | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const done = useRef(false);
  const fired = useRef<Set<string>>(new Set());

  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };

  useEffect(() => {
    let cancelled = false;
    const timeout = window.setTimeout(() => {
      report("RichAds n'a pas répondu à temps");
      finish();
    }, maxWaitMs);
    fillRichAdsMacros(url)
      .then((u) => loadVast(u, 0, report))
      .then((a) => {
        if (cancelled) return;
        if (!a) return finish();
        window.clearTimeout(timeout);
        setAd(a);
      })
      .catch((e) => {
        if (cancelled) return;
        report(`requête échouée (bloqueur de pub, CORS ou erreur HTTP) : ${e instanceof Error ? e.message : e}`);
        finish();
      });
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  // Son activé si le navigateur l'accepte, sinon muet ; et jamais d'écran noir bloqué.
  const stall = useRef<number>(0);
  const armStall = () => {
    window.clearTimeout(stall.current);
    stall.current = window.setTimeout(finish, STALL_MS);
  };
  useEffect(() => {
    const v = videoRef.current;
    if (!ad || !v) return;
    armStall();
    v.play().catch(() => {
      v.muted = true;
      v.play().catch(finish);
    });
    return () => window.clearTimeout(stall.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ad]);

  const fire = (ev: string) => {
    if (!ad || fired.current.has(ev)) return;
    fired.current.add(ev);
    ping(ad.events[ev]);
  };

  if (!ad) {
    return (
      <div className="absolute inset-0 z-30 bg-black flex items-center justify-center text-xs text-white/60">
        Chargement…
      </div>
    );
  }

  const canSkip = left !== null && left <= 0;

  return (
    <div className="absolute inset-0 z-30 bg-black">
      <video
        ref={videoRef}
        src={ad.mediaUrl}
        playsInline
        className="absolute inset-0 w-full h-full object-contain"
        onPlay={() => {
          if (!fired.current.has("impression")) {
            fired.current.add("impression");
            ping(ad.impressions);
          }
          fire("start");
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          armStall();
          if (ad.skipAfter !== null) setLeft(Math.ceil(ad.skipAfter - v.currentTime));
          else setLeft(Math.ceil(5 - v.currentTime)); // pas de délai indiqué : passage possible après 5 s
          if (v.duration) {
            const p = v.currentTime / v.duration;
            if (p >= 0.25) fire("firstQuartile");
            if (p >= 0.5) fire("midpoint");
            if (p >= 0.75) fire("thirdQuartile");
          }
        }}
        onEnded={() => {
          fire("complete");
          finish();
        }}
        onError={() => {
          report("le fichier vidéo de la pub ne se lit pas");
          ping(ad.errors);
          finish();
        }}
        onClick={() => {
          if (!ad.clickUrl) return;
          fire("clickTracking");
          const native = (window as any).MagiNative;
          if (native?.openExternal) native.openExternal(ad.clickUrl);
          else window.open(ad.clickUrl, "_blank", "noopener,noreferrer");
        }}
      />
      <span className="absolute top-2 left-2 rounded bg-black/70 px-2 py-0.5 text-[11px] text-white">Publicité · la suite démarre après</span>
      <button
        onClick={() => {
          if (!canSkip) return;
          fire("skip");
          finish();
        }}
        className="absolute bottom-3 right-3 rounded-full bg-black/75 border border-white/30 px-4 py-2 text-xs font-semibold text-white disabled:opacity-70"
        disabled={!canSkip}
      >
        {canSkip ? "Passer ›" : left !== null ? `Passer dans ${left} s` : "…"}
      </button>
    </div>
  );
}
