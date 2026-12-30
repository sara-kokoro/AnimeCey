import { motion } from "framer-motion";
import { CloudDownload, Home, LayoutGrid, Newspaper } from "lucide-react";
import { Link, useLocation } from "@/lib/router";
import { useDownloadsStore } from "@/stores/downloads";
import { ProfileAvatar } from "./art/avatars";
import { useProfiles } from "./lib/profiles";

const TABS = [
  { to: "/", label: "Accueil", icon: Home },
  { to: "/catalogue", label: "Explorer", icon: LayoutGrid },
  { to: "/telechargements", label: "Hors ligne", icon: CloudDownload },
  { to: "/blog", label: "Journal", icon: Newspaper },
  { to: "/parametres", label: "Moi", icon: null },
];
const HIDE = ["/watch", "/admin", "/auth", "/plans", "/paiement", "/code"];

export function TabBar() {
  const { pathname } = useLocation();
  const busy = useDownloadsStore((s) => s.tasks.filter((t) => t.status === "pending" || t.status === "downloading").length);
  const avatar = useProfiles((s) => s.current?.avatar);
  if (HIDE.some((p) => pathname.startsWith(p))) return null;
  return (
    <nav aria-label="Navigation principale" className="fixed inset-x-3 z-50" style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 10px)", viewTransitionName: "tabbar" }}>
      <ul className="grid grid-cols-5 h-[68px] rounded-[26px] bg-surface/95 backdrop-blur-xl border border-border shadow-card px-1.5">
        {TABS.map(({ to, label, icon: Icon }) => {
          const on = to === "/" ? pathname === "/" : pathname.startsWith(to);
          return (
            <li key={to} className="relative">
              <Link to={to} aria-current={on ? "page" : undefined} className={`relative h-full flex flex-col items-center justify-center gap-1 text-[11px] font-bold ${on ? "text-primary" : "text-foreground/75"}`}>
                {on && <motion.span layoutId="tab" transition={{ type: "spring", stiffness: 420, damping: 32 }} className="absolute inset-x-0 inset-y-1.5 rounded-[20px] bg-primary/12" />}
                <motion.span className="relative" animate={on ? { y: [0, -5, 0] } : { y: 0 }} transition={{ duration: 0.35 }}>
                  {Icon ? <Icon className="w-6 h-6" strokeWidth={2.4} /> : <ProfileAvatar id={avatar} size={25} className={`block ${on ? "ring-2 ring-primary" : ""}`} />}
                  {to === "/telechargements" && busy > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-highlight text-highlight-foreground text-[10px] font-black grid place-items-center">{busy}</span>
                  )}
                </motion.span>
                <span className="relative">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
