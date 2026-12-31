import { useEffect, useState } from "react";
import {
  Facebook,
  HeartHandshake,
  MessageCircle,
  Send,
  Smartphone,
  X,
  ArrowUpRight,
  Sparkles,
  Link2,
  Newspaper,
} from "lucide-react";
import { Link, useLocation } from "@/lib/router";
import { APP } from "@/config/app";
import { SOCIAL } from "@/config/social";
import { useIsApp } from "@/hooks/useIsApp";
import { Drawer, DrawerContent, DrawerTitle, DrawerDescription } from "@/components/ui/drawer";
import logo from "./img/brand/mage.png";
import { communityDue } from "./lib/community";
const KEY = "magi:communitySeen";
const SKIP = ["/watch", "/admin", "/auth", "/don", "/telechargements", "/plans", "/paiement", "/code"];
export function CommunityPopup() {
  const isApp = useIsApp();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener("magi:open-community", show);
    return () => window.removeEventListener("magi:open-community", show);
  }, []);
  useEffect(() => {
    setOpen(false);
    if (SKIP.some((p) => pathname.startsWith(p))) return;
    try {
      if (!communityDue(Number(localStorage.getItem(KEY) ?? 0), Date.now())) return;
    } catch {}
    const id = window.setTimeout(() => setOpen(true), 7000);
    return () => window.clearTimeout(id);
  }, [pathname]);
  const close = () => {
    setOpen(false);
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {}
  };
  if (SKIP.some((p) => pathname.startsWith(p))) return null;
  return (
    <>
      <button
        aria-label="Ouvrir la communauté"
        onClick={() => setOpen(true)}
        className="fixed bottom-[104px] md:bottom-7 left-4 md:left-7 z-40 flex items-center gap-2 rounded-full border border-border bg-surface/95 backdrop-blur-xl p-3 md:px-5 shadow-xl text-xs font-extrabold"
      >
        <MessageCircle size={18} className="text-primary" />
        <span className="hidden sm:inline">Le cercle Magi</span>
      </button>
      <Drawer
        open={open}
        onOpenChange={(value) => {
          if (!value) close();
          else setOpen(true);
        }}
      >
        <DrawerContent className="mx-auto max-w-xl rounded-t-[30px] p-6 md:p-8 bg-surface max-h-[92dvh] overflow-y-auto z-[70]">
          <button className="sheet-close" onClick={close} aria-label="Fermer la communauté">
            <X size={16} />
          </button>
          <div className="text-center mt-4">
            <img
              src={logo}
              alt="Magi-Stream"
              className="w-20 h-20 object-contain rounded-2xl mx-auto mb-5"
            />
            <p className="text-primary text-[10px] tracking-[3px] uppercase font-extrabold mb-3">
              Le cercle Magi
            </p>
            <DrawerTitle className="font-display font-black text-3xl tracking-tight">
              Ne perdons jamais
              <br />
              le fil de l'histoire.
            </DrawerTitle>
            <DrawerDescription className="mt-4 leading-relaxed">
              Tes univers préférés. Les bonnes personnes.
              <br />
              La communauté qui ne coupe jamais au générique.
            </DrawerDescription>
          </div>
          <div className="mt-6 divide-y divide-border">
            {[
              {
                icon: Newspaper,
                title: "L'actu de tous tes univers",
                text: "Animés, films et séries : les nouveautés à ne pas rater.",
              },
              {
                icon: Sparkles,
                title: "Les mêmes passions, ensemble",
                text: "Partage tes découvertes et trouve ton prochain coup de cœur.",
              },
              {
                icon: Link2,
                title: "Toujours le bon lien",
                text: "Retrouve Magi-Stream et les annonces de la communauté.",
              },
            ].map(({ icon: Icon, title, text }) => (
              <div key={title} className="py-4 flex gap-4 items-center">
                <Icon className="shrink-0 text-primary" size={22} />
                <div>
                  <h3 className="text-sm font-extrabold">{title}</h3>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{text}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 grid gap-2">
            {SOCIAL.telegram && (
              <a
                href={SOCIAL.telegram}
                target="_blank"
                rel="noopener noreferrer"
                onClick={close}
                className="flex items-center justify-center gap-2 bg-primary text-primary-foreground rounded-xl py-4 text-sm font-extrabold"
              >
                <Send size={18} />
                Rejoindre sur Telegram
                <ArrowUpRight size={17} />
              </a>
            )}
            <div className="grid grid-cols-2 gap-2">
              <a
                href={SOCIAL.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                onClick={close}
                className="flex items-center justify-center gap-2 border border-border rounded-xl py-3 text-xs font-bold"
              >
                <MessageCircle size={17} />
                WhatsApp
              </a>
              <a
                href={SOCIAL.facebook}
                target="_blank"
                rel="noopener noreferrer"
                onClick={close}
                className="flex items-center justify-center gap-2 border border-border rounded-xl py-3 text-xs font-bold"
              >
                <Facebook size={17} />
                Facebook
              </a>
            </div>
          </div>
          <div className="grid grid-cols-2 mt-5 gap-3 text-[11px] font-bold">
            {!isApp && APP.apkUrl.trim() && (
              <a
                href={APP.apkUrl}
                onClick={close}
                className="flex items-center justify-center gap-2"
              >
                <Smartphone size={16} />
                L'application Android
              </a>
            )}
            <Link to="/don" onClick={close} className="flex items-center justify-center gap-2">
              <HeartHandshake size={16} />
              Soutenir Magi
            </Link>
          </div>
          <button
            onClick={close}
            className="text-xs font-bold text-muted-foreground text-center mt-6"
          >
            Plus tard, promis.
          </button>
        </DrawerContent>
      </Drawer>
    </>
  );
}
