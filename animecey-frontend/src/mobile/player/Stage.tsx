/** Cadre du lecteur. En mode TV il couvre tout l'écran ; le bouton retour du téléphone en sort avant de quitter la page. */
import { useEffect, type ReactNode } from "react";
import { useBlocker } from "@tanstack/react-router";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { followFullscreen, leaveTv, useTv } from "../lib/tv";

export function Stage({ children, className, exitButton }: { children: ReactNode; className?: string; exitButton?: boolean }) {
  const { on, rotated } = useTv();
  useEffect(() => {
    document.addEventListener("fullscreenchange", followFullscreen);
    return () => { document.removeEventListener("fullscreenchange", followFullscreen); leaveTv(); };
  }, []);
  useBlocker({
    enableBeforeUnload: false,
    shouldBlockFn: ({ action }) => { if (action !== "BACK" || !useTv.getState().on) return false; leaveTv(); return true; },
  });
  return (
    <div className={cn("magi-stage relative w-full aspect-video overflow-hidden bg-black", className, on && "magi-tv", on && rotated && "magi-rotated")}>
      {children}
      {on && exitButton && <button onClick={leaveTv} aria-label="Quitter le plein écran" className="absolute left-5 top-5 z-40 w-12 h-12 rounded-full bg-black/60 text-white grid place-items-center"><X className="w-6 h-6" /></button>}
    </div>
  );
}
