/** Application Android MagiStream : toute l'interface est dans l'APK, le réseau ne transporte que les données. */
import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "framer-motion";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRootRoute, createRoute, createRouter, Outlet, RouterProvider, type RouteComponent, useRouterState } from "@tanstack/react-router";
import "./mobile.css";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppAds } from "@/components/ads/AppAds";
import { DownloadAdModal } from "@/components/ads/DownloadAdModal";
import { CommunityPopup } from "@/components/CommunityPopup";
import { SurpriseMe } from "@/components/discovery/SurpriseMe";
import { UpdateNotice } from "@/components/UpdateNotice";
import { initNativeBridge } from "@/lib/nativeBridge";
import { trackPing } from "@/lib/track";
import { getEntitlements, useEntitlements } from "@/lib/entitlements";
import { useAuthStore } from "@/stores/auth";
import { syncNativeDownloads } from "@/stores/downloads";
import { Intro } from "./Intro";
import { AdGate, adGate } from "./Gate";
import { needsWelcome, ProfileGate, Welcome } from "./ProfileGate";
import { SessionNotice } from "./SessionNotice";
import { TabBar } from "./TabBar";
import { clearPrivateCache, persistCache, restoreCache } from "./lib/cache";
import { usePrefs } from "./lib/prefs";
import { installSession, usePlanSync } from "./lib/session";
import { applyTheme, useTheme } from "./lib/theme";
import { useProfiles } from "./lib/profiles";
import { Empty, cta } from "./ui";
import AppHome from "./screens/AppHome";
import AppDetail from "./screens/AppDetail";
import AppDownloads from "./screens/AppDownloads";
import AppCalendar from "./screens/AppCalendar";
import AppBlog, { AppBlogPost } from "./screens/AppBlog";
import AppAccount from "./screens/AppAccount";
import AppPlans from "./screens/AppPlans";
import AppCode from "./screens/AppCode";
import Catalogue from "@/components/screens/Catalogue";
import Genres from "@/components/screens/Genres";
import Search from "@/components/screens/Search";
import Watch from "@/components/screens/Watch";
import Auth from "@/components/screens/Auth";
import Notifications from "@/components/screens/Notifications";
import Legal from "@/components/screens/Legal";
import Contact from "@/components/screens/Contact";
import Don from "@/components/screens/Don";
import Pub from "@/components/screens/Pub";
import { Link, useNavigate } from "@/lib/router";

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, gcTime: 24 * 3600_000 } } });
restoreCache(qc);
persistCache(qc);
installSession();
// thème choisi (Mage) appliqué avant le premier affichage, pour éviter un flash sombre
applyTheme(getEntitlements().limits.themes ? useTheme.getState().theme : "sombre");

/** Regarder demande un compte (les fiches, le calendrier et le journal restent ouverts à tous). */
function WatchGate() {
  const ok = useAuthStore((s) => s.isAuthenticated);
  const nav = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [pass, setPass] = useState("");
  useEffect(() => { if (ok) void adGate().then((y) => (y ? setPass(path) : void nav("/"))); }, [ok, path]); // eslint-disable-line
  if (ok) return pass === path ? <Watch /> : <div className="min-h-screen bg-background" />;
  return <div className="min-h-screen grid content-center"><Empty eyes="happy" pose="wave" title="Montre ta carte." text="Connecte-toi pour regarder et garder ta progression."><Link to="/auth" className={cta}>Me connecter</Link></Empty></div>;
}

function Shell() {
  const navigate = useNavigate();
  const intro = usePrefs((s) => s.intro);
  const authed = useAuthStore((s) => s.isAuthenticated);
  const { asking, reset } = useProfiles();
  const [introOn, setIntroOn] = useState(intro);
  const [welcome, setWelcome] = useState(needsWelcome);
  const path = useRouterState({ select: (s) => s.location.pathname });
  const done = useCallback(() => setIntroOn(false), []);
  usePlanSync();
  const { limits } = useEntitlements();
  const theme = useTheme((s) => s.theme);
  useEffect(() => { applyTheme(limits.themes ? theme : "sombre"); }, [limits.themes, theme]);

  useEffect(() => {
    trackPing();
    void syncNativeDownloads();
    void initNativeBridge();
    // un clic sur une notification pendant que l'app est ouverte (voir MainActivity.java)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).__magiOpen = (p: string) => p.startsWith("/") && navigate(p);
  }, [navigate]);
  // Déconnexion : rien de l'ancien compte ne reste à l'écran
  const was = useRef(authed);
  useEffect(() => {
    if (was.current && !authed) {
      reset();
      clearPrivateCache(qc);
    }
    was.current = authed;
  }, [authed, reset]);

  return (
    <>
      <UpdateNotice />
      <SessionNotice />
      {authed || /^\/(auth|legal|contact)/.test(path) ? <Outlet /> : <div className="min-h-screen grid content-center"><Empty eyes="happy" pose="wave" title="Connecte-toi d'abord." text="Un compte gratuit suffit pour entrer sur MagiStream."><Link to="/auth" className={cta}>Me connecter ou m'inscrire</Link></Empty></div>}
      <AdGate />
      {authed && <TabBar />}
      <DownloadAdModal />
      <CommunityPopup />
      <SurpriseMe />
      {authed && asking && <ProfileGate />}
      {!authed && welcome && <Welcome onClose={() => setWelcome(false)} />}
      {introOn ? <Intro onDone={done} /> : <AppAds />}
    </>
  );
}

const root = createRootRoute({
  component: Shell,
  notFoundComponent: () => <div className="min-h-screen grid content-center"><Empty who="ghost" title="Il n'y a rien ici." text="À part moi. Bouh."><Link to="/" className={cta}>Retour à l'accueil</Link></Empty></div>,
});
const r = (path: string, component: ComponentType) => createRoute({ getParentRoute: () => root, path, component: component as RouteComponent });
const later = (load: () => Promise<{ default: ComponentType }>) => { const C = lazy(load); return () => <Suspense fallback={null}><C /></Suspense>; };
const admin = createRoute({ getParentRoute: () => root, path: "/admin", component: later(() => import("@/components/admin/AdminLayout").then((m) => ({ default: m.AdminLayout }))) as RouteComponent });
const ad = (path: string, load: () => Promise<{ default: ComponentType }>) => createRoute({ getParentRoute: () => admin, path, component: later(load) as RouteComponent });

const routeTree = root.addChildren([
  r("/", AppHome), r("/anime/$id", AppDetail), r("/watch/$id", WatchGate), r("/telechargements", AppDownloads), r("/calendrier", AppCalendar),
  r("/blog", AppBlog), r("/blog/$slug", AppBlogPost), r("/parametres", AppAccount), r("/profile", AppAccount),
  r("/catalogue", () => <Catalogue />), r("/genre/$slug", () => <Catalogue />), r("/genres", Genres), r("/search", Search),
  r("/films", () => <Catalogue presetType="film" title="Films" subtitle="Le grand écran, dans ta main." />), r("/series", () => <Catalogue presetType="serie" title="Séries" subtitle="Encore un épisode. Promis." />),
  r("/films-japanime", () => <Catalogue presetType="film" presetCategory="anime" title="Films Japanime" subtitle="L'animation japonaise en format long." />),
  r("/plans", AppPlans), r("/code", AppCode), r("/auth", Auth), r("/notifications", Notifications), r("/legal", Legal), r("/contact", Contact), r("/don", Don), r("/donate", Don), r("/pub", Pub),
  admin.addChildren([
    ad("/", () => import("@/components/screens/admin/AdminDashboard")), ad("/animes", () => import("@/components/screens/admin/AdminAnimes")), ad("/blog", () => import("@/components/screens/admin/AdminBlog")),
    ad("/folders", () => import("@/components/screens/admin/AdminFolders")), ad("/users", () => import("@/components/screens/admin/AdminUsers")), ad("/broadcast", () => import("@/components/screens/admin/AdminBroadcast")), ad("/comments", () => import("@/components/screens/admin/AdminComments")),
  ]),
]);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const router = createRouter({ routeTree, scrollRestoration: true, defaultErrorComponent: Oops } as any);

function Oops({ error }: { error: Error }) {
  return <div className="min-h-screen grid content-center"><Empty who="ghost" eyes="sad" title="Là, j'ai rien fait." text={`Cette page a trébuché : ${error.message}`}><button className={cta} onClick={() => location.assign("/")}>Retour à l'accueil</button></Empty></div>;
}

class Guard extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  render() {
    if (!this.state.err) return this.props.children;
    return <div className="min-h-screen grid content-center"><Empty who="ghost" eyes="sad" title="Là, j'ai rien fait." text={`L'app a trébuché : ${this.state.err.message}`}><button className={cta} onClick={() => location.assign("/")}>Relancer</button></Empty></div>;
  }
}

createRoot(document.getElementById("root")!).render(
  <Guard><QueryClientProvider client={qc}><MotionConfig reducedMotion="user"><TooltipProvider><Toaster position="top-center" theme="dark" duration={2400} offset={76} mobileOffset={{ top: 76 }} />{/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
    <RouterProvider router={router as any} /></TooltipProvider></MotionConfig></QueryClientProvider></Guard>,
);
