import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { trackPing } from "@/lib/track";
import { initNativeBridge } from "@/lib/nativeBridge";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { AppAds } from "@/components/ads/AppAds";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BottomNav } from "@/components/layout/BottomNav";
import { DownloadAdModal } from "@/components/ads/DownloadAdModal";
import { registerAppSw } from "@/lib/pwaRegister";
import { syncNativeDownloads } from "@/stores/downloads";
import { DownloadDiagnostic } from "@/components/downloads/DownloadDiagnostic"; // TEMPORAIRE
import { SurpriseMe } from "@/components/discovery/SurpriseMe";
import { CommunityPopup } from "@/components/CommunityPopup";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-7xl font-extrabold text-primary">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page introuvable</h2>
        <p className="mt-2 text-sm text-muted-foreground">Cette page n'existe pas ou a été déplacée.</p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Retour à l'accueil
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Cette page n'a pas pu se charger</h1>
        <p className="mt-2 text-sm text-muted-foreground">Une erreur est survenue. Réessaie ou reviens à l'accueil.</p>
        {error instanceof Error && <p className="mt-2 text-xs text-muted-foreground/70 break-words">{error.message}</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Réessayer
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground"
          >
            Accueil
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Magi-Stream : animés en streaming VF et VOSTFR gratuit, films et séries" },
      {
        name: "description",
        content: "Un écran. Tous tes univers. Animés, films et séries : explore Magi-Stream et son journal.",
      },
      { name: "author", content: "Magi-Stream" },
      { name: "google-site-verification", content: "ZbxEK1gCea-RkCx-QMlKBKjWUKeY1LIo4s0q5SYlrTo" },
      { name: "theme-color", content: "#0b0b0b" },
      { property: "og:site_name", content: "Magi-Stream" },
      { property: "og:title", content: "Magi-Stream — Un écran. Tous tes univers." },
      { property: "og:description", content: "Animés, films, séries et histoires à partager. Explore tous tes univers sur Magi-Stream." },
      { property: "og:locale", content: "fr_FR" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "79f509689760a3f6d5bdd13a54dc8af09f37716d", content: "79f509689760a3f6d5bdd13a54dc8af09f37716d" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/icon-192.png" },
      { rel: "manifest", href: "/site.webmanifest" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;700;800;900&family=DM+Sans:wght@400;500;600;700&display=swap",
      },
    ],
    scripts: [
      {
        // Les liens de partage go.magi-stream.online ouvrent l'app si elle est installée ; sinon on arrive ici
        // et on est renvoyé vers le vrai site. /.well-known/ reste servi tel quel (vérification Android).
        children:
          "if(location.hostname==='go.magi-stream.online'&&location.pathname.indexOf('/.well-known/')!==0){location.replace('https://www.magi-stream.online'+location.pathname+location.search+location.hash)}",
      },
      { src: "https://www.googletagmanager.com/gtag/js?id=G-4P94D5B3PM", async: true },
      {
        children:
          "window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-4P94D5B3PM');",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className="dark" style={{ backgroundColor: "#070707", colorScheme: "dark" }}>
      <head>
        <HeadContent />
      </head>
      <body style={{ backgroundColor: "#070707", color: "#f8f8f8" }}>
        {/* Texte et liens dans le HTML de départ : lisibles par Google même avant le chargement de la page */}
        <div className="sr-only">
          <p>Magi-Stream : animés en streaming VF et VOSTFR gratuit, films et séries en HD.</p>
          <nav aria-label="Pages principales">
            <a href="/">Accueil</a> <a href="/catalogue">Catalogue</a> <a href="/series">Séries</a>{" "}
            <a href="/films">Films</a> <a href="/films-japanime">Films d'animation japonaise</a>{" "}
            <a href="/calendrier">Calendrier des sorties</a> <a href="/genres">Genres</a>
          </nav>
        </div>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  useEffect(() => {
    void registerAppSw();
    trackPing();
    void initNativeBridge();
    void syncNativeDownloads(); // application Android : relie la page au service de téléchargement natif
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <DownloadDiagnostic />
        <AppAds />
        <Sonner />
        <div className="pb-20 md:pb-0">
          <Outlet />
        </div>
        <BottomNav />
        <DownloadAdModal />
        <CommunityPopup />
        <SurpriseMe />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
