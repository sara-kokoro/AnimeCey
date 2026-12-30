import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { ChevronRight, Lock, Pencil, Send, Crown, Facebook, MessageCircle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate } from "@/lib/router";
import { fetchTopRated, fetchTopWeek } from "@/api/animes";
import { fetchFavorites, fetchWatchlist } from "@/api/users";
import { APP } from "@/config/app";
import { getWifiOnly, setWifiOnly } from "@/lib/appPrefs";
import { fmtSize } from "@/lib/fileSize";
import { listVideos } from "@/lib/offlineDb";
import { PLAN_NAME, untilLabel, useEntitlements } from "@/lib/entitlements";
import { useAuthStore } from "@/stores/auth";
import type { Anime } from "@/types";
import { Navbar } from "../AppBar";
import { NightScene } from "../art/NightScene";
import { ProfileAvatar } from "../art/avatars";
import { artUrl } from "../art/img";
import { ProfileEditor } from "../ProfileEditor";
import { usePrefs } from "../lib/prefs";
import { useProfiles } from "../lib/profiles";
import { THEMES, useTheme } from "../lib/theme";
import { share, openOutside } from "../lib/api";
import { SOCIAL } from "@/config/social";
import { ShareScene } from "../art/ShareScene";
import { PremiumHint } from "../PremiumHint";
import { downloadsLeft } from "../PlaybackGate";
import { PosterCard, Row, Switch, WideCard, cta } from "../ui";

type Ref = { id: number; anime: Anime };
const Group = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="mt-10 px-5"><h2 className="font-display font-black text-[23px] tracking-[-.5px]">{title}</h2><div className="mt-2 divide-y divide-border">{children}</div></section>;
function Line({ label, value, to, onClick, danger }: { label: string; value?: string; to?: string; onClick?: () => void; danger?: boolean }) {
  const inner = <><span className={`flex-1 font-bold text-[16px] ${danger ? "text-destructive" : ""}`}>{label}</span>{value && <span className="text-[14px] font-semibold text-muted-foreground max-w-[50%] truncate">{value}</span>}{(to || onClick) && !danger && <ChevronRight className="w-5 h-5 text-muted-foreground" />}</>;
  const cls = "w-full min-h-[60px] flex items-center gap-3 text-left";
  if (to) return <Link to={to} className={cls}>{inner}</Link>;
  return onClick ? <button onClick={onClick} className={cls}>{inner}</button> : <div className={cls}>{inner}</div>;
}

export default function AppAccount() {
  const nav = useNavigate();
  const { user, isAuthenticated, isAdmin, logout } = useAuthStore();
  const { current, ask, reset, offline } = useProfiles();
  const prefs = usePrefs();
  const [edit, setEdit] = useState(false);
  const [wifi, setWifi] = useState(getWifiOnly);
  const [stock, setStock] = useState("");
  const { plan, until, paid, limits } = useEntitlements();
  const theme = useTheme();
  const [icon, setIcon] = useState("default");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nativeIcons = typeof (window as any).MagiNative?.setAppIcon === "function";
  const iconChoices = ["maki", "bouh", "nuit"].filter((n) => artUrl(`icons/${n}`));
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    try { const n = (window as any).MagiNative; if (typeof n?.getAppIcon === "function") setIcon(String(n.getAppIcon())); } catch { /* icône d'origine */ }
  }, []);
  const pickIcon = (id: string) => {
    if (id !== "default" && !limits.appIcons) { toast.info("Les icônes à débloquer sont réservées aux plans Pro et Mage."); nav("/plans"); return; }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ok = (window as any).MagiNative?.setAppIcon?.(id);
    if (ok) { setIcon(id); toast.success("Icône changée. Le lanceur peut mettre quelques secondes."); }
    else toast.error("Cette icône n'est pas disponible dans cette version.");
  };
  const list = useQuery<Ref[]>({ queryKey: ["watchlist-app"], queryFn: () => fetchWatchlist(), enabled: isAuthenticated });
  const favs = useQuery<Ref[]>({ queryKey: ["favorites"], queryFn: fetchFavorites, enabled: isAuthenticated });
  const top = useQuery({ queryKey: ["top-week"], queryFn: fetchTopWeek, staleTime: 300_000 });
  const reco = useQuery({ queryKey: ["top-rated"], queryFn: fetchTopRated, staleTime: 300_000 });
  useEffect(() => { listVideos().then((v) => setStock(v.length ? `${v.length}, ${fmtSize(v.reduce((n, x) => n + x.size, 0))}` : "Aucun")).catch(() => setStock("")); }, []);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const version = Number((window as any).MagiNative?.appVersion?.() ?? 0);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <header className="relative h-[380px] overflow-hidden">
        <NightScene className="absolute inset-0 w-full h-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/20 to-transparent" />
        <div className="absolute inset-x-0 bottom-3 flex flex-col items-center">
          <motion.button initial={{ scale: 0.8 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 16 }} onClick={() => (isAuthenticated ? current?.id && !offline ? setEdit(true) : ask() : nav("/auth"))} aria-label="Modifier mon profil" className="relative">
            <ProfileAvatar id={current?.avatar} size={132} className="ring-4 ring-background" />
            {isAuthenticated && <span className="absolute bottom-0 right-0 w-11 h-11 rounded-full bg-foreground text-background grid place-items-center"><Pencil className="w-5 h-5" /></span>}
          </motion.button>
          <h1 className="mt-4 font-display font-black text-[34px] leading-none tracking-[-1px]">{isAuthenticated ? (current?.name ?? user?.username) : "Salut, toi."}</h1>
        </div>
      </header>

      <div className="mx-5 mt-4 flex justify-center gap-3 text-xs font-bold"><span className="magi-pill"><Crown className="w-4 h-4 text-primary" />{PLAN_NAME[plan]}</span><span className="magi-pill">{stock || "Ta bibliothèque"}</span></div>
      <div className="mx-5 mt-5"><PremiumHint /></div>
      <div className="px-5 pt-3">{isAuthenticated ? <button onClick={ask} className="w-full h-14 rounded-2xl border border-foreground/30 font-extrabold">Changer de profil</button> : <button onClick={() => nav("/auth")} className={cta}>Me connecter</button>}</div>

      {!!list.data?.length && <Row title="Ma liste">{list.data.map((r) => <PosterCard key={r.id} anime={r.anime} />)}</Row>}
      {!!favs.data?.length && <Row title="Mes coups de cœur">{favs.data.map((r) => <PosterCard key={r.anime.id} anime={r.anime} />)}</Row>}
      {!!reco.data?.length && <Row title="On parie que tu vas aimer">{reco.data.slice(0, 10).map((a) => <WideCard key={a.id} anime={a} note={`Noté ${a.score} sur 10`} />)}</Row>}
      {!!top.data?.length && <Row title="Ce que tout le monde regarde">{top.data.slice(0, 10).map((a, i) => <WideCard key={a.id} anime={a} rank={i + 1} />)}</Row>}

      <section className="magi-share mx-5 mt-11 rounded-[30px] p-5 overflow-hidden">
        <ShareScene /><p className="text-xs font-black tracking-[3px] text-primary uppercase">Les bons univers se partagent</p><h2 className="mt-3 font-display font-black text-[30px] leading-tight">Fais tourner l’app.<br />Pas les spoilers.</h2>
        <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">Offre à ta bande des soirées qui finissent par « encore un épisode ». Envoie l’APK directement, même par Bluetooth.</p>
        <button onClick={() => { const native = (window as unknown as { MagiNative?: { shareApk?: () => void } }).MagiNative; if (native?.shareApk) native.shareApk(); else toast.info("Le partage du fichier APK est disponible dans l’application Android installée."); }} className={`${cta} mt-4`}><Send className="w-5 h-5" />Envoyer le fichier</button>
      </section>

      <section className="mx-5 mt-7 rounded-[26px] bg-surface border border-border p-5"><h2 className="font-display font-black text-2xl flex items-center gap-2"><Sparkles className="text-primary w-6 h-6" />Le cercle Magi</h2><p className="mt-2 text-sm text-muted-foreground">Les nouveautés, les annonces et ta communauté. Garde le lien.</p><div className="mt-4 grid grid-cols-3 gap-2">{[{ label: "Telegram", url: SOCIAL.telegram, Icon: Send }, { label: "WhatsApp", url: SOCIAL.whatsapp, Icon: MessageCircle }, { label: "Facebook", url: SOCIAL.facebook, Icon: Facebook }].filter((x) => x.url).map(({ label, url, Icon }) => <button key={label} onClick={() => openOutside(url)} className="min-h-20 rounded-2xl border border-border flex flex-col items-center justify-center gap-2 text-xs font-bold"><Icon className="w-6 h-6 text-primary" />{label}</button>)}</div></section>
      <Group title="Abonnement">
        <Line label="Mon plan" value={paid ? `${PLAN_NAME[plan]}, jusqu'au ${untilLabel(until)}` : "Gratuit"} to="/plans" />
        <Line label="J'ai un code" to="/code" />
      </Group>
      <Group title="Apparence">
        <div className="py-4 grid grid-cols-3 gap-3">
          {THEMES.map((t) => {
            const locked = t.id !== "sombre" && !limits.themes;
            const on = (limits.themes ? theme.theme : "sombre") === t.id;
            return (
              <button key={t.id} aria-pressed={on} onClick={() => { if (locked) { toast.info("Les thèmes sont réservés au plan Mage."); nav("/plans"); return; } theme.set(t.id); }} className={`relative rounded-2xl p-2 text-left border-2 ${on ? "border-primary" : "border-border"}`}>
                <span className="block h-16 rounded-xl overflow-hidden" style={{ background: t.swatch[0] }}><span className="block h-full w-full" style={{ background: `linear-gradient(135deg, transparent 62%, ${t.swatch[1]} 62%)` }} /></span>
                <span className="mt-2 block font-bold text-[14px] leading-tight">{t.name}</span>
                {locked && <Lock className="absolute top-3.5 right-3.5 w-4 h-4 text-foreground/80" />}
              </button>
            );
          })}
        </div>
      </Group>
      {nativeIcons && iconChoices.length > 0 && (
        <Group title="Icône de l'app">
          <div className="py-4 flex gap-3 overflow-x-auto no-scrollbar">
            {[{ id: "default", name: "MagiStream", url: "/icon-512.png" }, ...iconChoices.map((n) => ({ id: n, name: n.charAt(0).toUpperCase() + n.slice(1), url: artUrl(`icons/${n}`) as string }))].map((o) => (
              <button key={o.id} aria-pressed={icon === o.id} onClick={() => pickIcon(o.id)} className="relative shrink-0 w-[84px] text-center">
                <img src={o.url} alt="" draggable={false} className={`w-[72px] h-[72px] mx-auto rounded-[18px] object-cover border-2 ${icon === o.id ? "border-primary" : "border-border"}`} />
                <span className="mt-1.5 block font-bold text-[13px]">{o.name}</span>
                {o.id !== "default" && !limits.appIcons && <Lock className="absolute top-1.5 right-2.5 w-4 h-4 text-foreground drop-shadow" />}
              </button>
            ))}
          </div>
        </Group>
      )}
      <Group title="Téléchargements"><Line label="Mes épisodes" value={stock} to="/telechargements" /><Switch on={wifi} onChange={(v) => { setWifi(v); setWifiOnly(v); }} label="Wi-Fi seulement" hint="Les téléchargements attendent le Wi-Fi." /></Group>
      <Group title="Ambiance"><Switch on={prefs.intro} onChange={(v) => prefs.set("intro", v)} label="Intro à l'ouverture" hint="Touche l'écran pour la passer." /><Switch on={prefs.pranks} onChange={(v) => prefs.set("pranks", v)} label="Les blagues de Bouh" hint={prefs.pranks ? "Il passe la tête de temps en temps." : "Il boude dans son coin."} /></Group>
      <Group title="Quoi de neuf"><Line label="Notifications" to="/notifications" /><Line label="Calendrier des sorties" to="/calendrier" /><Line label="Demander un titre" to="/catalogue" /><Line label="La communauté" onClick={() => window.dispatchEvent(new Event("magi:open-community"))} /></Group>
      <Group title="Compte et infos">
        {isAdmin && <Line label="Administration" to="/admin" />}
        <Line label="Mentions légales" to="/legal" /><Line label="Nous écrire" to="/contact" /><Line label="Soutenir MagiStream" to="/don" />
        {version > 0 && <Line label="Version" value={String(version)} />}
        {isAuthenticated && <Line label="Se déconnecter" danger onClick={() => { logout(); reset(); nav("/"); }} />}
      </Group>
      <div className="h-36" />
      {edit && current && <ProfileEditor profile={current} onClose={() => setEdit(false)} />}
    </div>
  );
}
