/** Intro d'ouverture, 100 % dans l'APK : le projecteur s'allume, le renard bondit, le fantôme signe. */
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { FoxLeap, Ghost } from "./art/Mascots";
import { artVideo } from "./art/img";

import poster from "./img/intro/poster.jpg";
import mage from "./img/brand/mage.png";

const WORD = [..."MagiStream"];
const TOTAL = 3400;
/** Si src/mobile/img/intro/intro.mp4 (ou .webm) existe, elle remplace l'animation dessinée. */
const VIDEO_MAX = 20_000;

export function Intro({ onDone }: { onDone: () => void }) {
  const calm = useReducedMotion();
  const video = calm ? undefined : (artVideo("intro/intro") ?? artVideo("kling_20261229_VIDEO_Create_a_h_5703_0"));
  const [show, setShow] = useState(true);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(false), calm ? 900 : video ? VIDEO_MAX : TOTAL);
    return () => clearTimeout(t);
  }, [calm, video]);
  return (
    <AnimatePresence onExitComplete={onDone}>
      {show && (
        <motion.div exit={{ opacity: 0, scale: 1.06 }} transition={{ duration: 0.4 }} onClick={() => setShow(false)} className="fixed inset-0 z-[100] bg-background overflow-hidden" role="presentation" data-testid="intro">
          {video ? (
            <><video src={video} poster={poster} preload="auto" autoPlay muted playsInline controls={false} disablePictureInPicture onPlaying={() => setReady(true)} onEnded={() => setShow(false)} onError={() => setShow(false)} className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${ready ? "opacity-100" : "opacity-0"}`} />{!ready && <div className="absolute inset-0 grid place-items-center bg-background"><img src={mage} alt="MagiStream" className="w-36 h-36 object-contain animate-pulse" /></div>}<p className="absolute bottom-12 inset-x-5 text-center text-sm font-semibold text-foreground/70">Touche l’écran pour entrer dans ton univers</p></>
          ) : (
            <>
          {/* faisceau du projecteur */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0.6, 1] }} transition={{ duration: 0.7, times: [0, 0.4, 0.55, 1] }} className="absolute inset-0 origin-top"
            style={{ clipPath: "polygon(46% 0, 54% 0, 118% 100%, -18% 100%)", background: "linear-gradient(to bottom, color-mix(in oklab, var(--primary) 55%, transparent), color-mix(in oklab, var(--primary) 5%, transparent) 78%)" }} />
          {/* poussière dans la lumière */}
          {Array.from({ length: 16 }, (_, i) => (
            <motion.span key={i} className="absolute rounded-full bg-foreground" style={{ width: 2 + (i % 3), height: 2 + (i % 3), left: `${18 + ((i * 37) % 64)}%`, top: `${22 + ((i * 53) % 66)}%` }} initial={{ opacity: 0 }} animate={{ opacity: [0, 0.55, 0], y: -46 - (i % 4) * 12 }} transition={{ duration: 2.4, delay: 0.3 + (i % 6) * 0.14 }} />
          ))}
          {/* traînée du bond */}
          <svg viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full" fill="none" aria-hidden="true">
            <motion.path d="M-60 560 C60 300 250 250 330 330 C400 400 330 500 200 500 C100 500 20 470 -40 430" stroke="var(--primary)" strokeWidth="7" strokeLinecap="round" initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: [0, 1, 1], opacity: [0, 1, 0] }} transition={{ delay: 0.75, duration: 1.5, times: [0, 0.65, 1], ease: "easeInOut" }} />
          </svg>
          <motion.div className="absolute left-0 top-1/2" initial={{ x: "-60vw", y: 90, rotate: -24 }} animate={{ x: ["-60vw", "18vw", "115vw"], y: [90, -150, 40], rotate: [-24, 0, 26] }} transition={{ delay: 0.5, duration: 1.15, ease: "easeInOut", times: [0, 0.5, 1] }}>
            <FoxLeap size={250} />
          </motion.div>
          {/* signature */}
          <div className="absolute inset-0 grid place-items-center">
            <div className="relative">
              <div aria-hidden="true" className="absolute bottom-full -mb-1 right-0 w-[100px] h-[112px] overflow-hidden flex items-end justify-center">
                <motion.div initial={{ y: 120, rotate: 10 }} animate={{ y: [120, -4, 6], rotate: [10, -6, 0] }} transition={{ delay: 2, duration: 0.6, times: [0, 0.7, 1] }}><Ghost size={86} eyes="wink" pose="signe" animated={false} /></motion.div>
              </div>
              <h1 aria-label="MagiStream" className="relative z-10 bg-transparent font-display font-black text-[52px] leading-none tracking-[-2.5px] flex">
                {WORD.map((c, i) => (
                  <motion.span key={i} aria-hidden="true" className={i > 3 ? "text-primary" : ""} initial={{ y: 60, opacity: 0, rotate: 12 }} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={{ delay: 1.35 + i * 0.045, type: "spring", stiffness: 480, damping: 22 }}>{c}</motion.span>
                ))}
              </h1>
              <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.35 }} className="mt-4 text-center text-sm font-semibold text-muted-foreground">Un écran. Tous tes univers.</motion.p>
            </div>
          </div>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
