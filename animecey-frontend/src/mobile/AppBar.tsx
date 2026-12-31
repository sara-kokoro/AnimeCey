/** Barre du haut de l'app. Remplace la Navbar du site (voir vite.app.config.ts). */
import { useEffect, useState } from "react";
import { ChevronLeft, Search } from "lucide-react";
import { Link, useLocation, useNavigate } from "@/lib/router";
import { NotificationBell } from "@/components/notifications/NotificationBell";

import mage from "./img/brand/mage.png";

const ROOTS = ["/", "/catalogue", "/telechargements", "/blog", "/parametres"];

export function Navbar() {
  const [solid, setSolid] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const f = () => setSolid(window.scrollY > 24);
    f();
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  const root = ROOTS.includes(pathname);
  return (
    <header className={`fixed top-0 inset-x-0 z-40 transition-colors duration-300 ${solid ? "bg-background/90 backdrop-blur-xl" : "bg-gradient-to-b from-background/80 to-transparent"}`} style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
      <div className="h-16 px-4 flex items-center gap-2">
        {root ? (
          <Link to="/" className="brand-wordmark flex items-center gap-2 font-display font-black text-[23px]"><img src={mage} alt="" className="h-11 w-11 rounded-xl object-contain" />Magi<span className="text-primary -ml-2">Stream</span></Link>
        ) : (
          <button onClick={() => (history.length > 1 ? navigate(-1) : navigate("/"))} aria-label="Retour" className="w-11 h-11 -ml-1 rounded-full bg-background/60 border border-border grid place-items-center active:scale-90 transition-transform">
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}
        <span className="flex-1" />
        <NotificationBell />
        <Link to="/search" aria-label="Rechercher" className="w-11 h-11 grid place-items-center active:scale-90 transition-transform"><Search className="w-6 h-6" strokeWidth={2.4} /></Link>
      </div>
    </header>
  );
}
