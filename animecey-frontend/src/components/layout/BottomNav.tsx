import { Link, useRouterState } from "@tanstack/react-router";
import { Home, CalendarDays, LayoutGrid, CloudDownload, Settings2 } from "lucide-react";
import { BlogIcon } from "@/components/blog/BlogIcon";
import { cn } from "@/lib/utils";

const items = [
  { to: "/", label: "Accueil", icon: Home, match: (p: string) => p === "/" },
  { to: "/blog", label: "Blog", icon: null, match: (p: string) => p.startsWith("/blog") },
  { to: "/catalogue", label: "Catalogue", icon: LayoutGrid, center: true, match: (p: string) => p.startsWith("/catalogue") },
  { to: "/telechargements", label: "Télécharg.", icon: CloudDownload, match: (p: string) => p.startsWith("/telechargements") },
  { to: "/parametres", label: "Paramètres", icon: Settings2, match: (p: string) => p.startsWith("/parametres") },
] as const;

/** Barre de navigation mobile fixe : gros boutons en gras, bouton Catalogue orange surélevé, Blog en couleurs. */
export function BottomNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (pathname.startsWith("/admin")) return null;

  return (
    <nav
      aria-label="Navigation principale"
      className="md:hidden fixed bottom-0 inset-x-0 z-50 border-t border-border bg-background/95 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="grid grid-cols-5 h-[72px]">
        {items.map((it) => {
          const Icon = it.icon;
          const active = it.match(pathname);
          if ("center" in it && it.center && Icon) {
            return (
              <li key={it.label} className="flex justify-center">
                <Link to={it.to} aria-label={it.label} className="-mt-7 flex flex-col items-center gap-1">
                  <span
                    className={cn(
                      "w-16 h-16 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-glow ring-4 ring-background transition-transform active:scale-95",
                      active && "scale-105",
                    )}
                  >
                    <Icon className="w-8 h-8" strokeWidth={2.75} />
                  </span>
                  <span className={cn("text-[12px] font-extrabold", active ? "text-primary" : "text-foreground/75")}>
                    {it.label}
                  </span>
                </Link>
              </li>
            );
          }
          return (
            <li key={it.label}>
              <Link
                to={it.to}
                className={cn(
                  "h-full flex flex-col items-center justify-center gap-1 text-[12px] font-extrabold transition-colors",
                  active ? "text-primary" : "text-foreground/75 hover:text-foreground",
                )}
              >
                {Icon ? <Icon className="w-7 h-7" strokeWidth={2.75} /> : <BlogIcon className="w-8 h-8" />}
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
