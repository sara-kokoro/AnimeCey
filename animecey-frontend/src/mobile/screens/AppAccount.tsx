import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, BadgePlus, Bell, Bookmark, CalendarDays, ChevronRight, CloudDownload, Crown, Facebook, FileText, HandHeart, Heart, Info, KeyRound, Lock, LogOut, Mail, MessageCircle, Pencil, Send, ShieldCheck, Sparkles, Users } from "lucide-react";
import { toast } from "sonner";
import { fetchTopRated, fetchTopWeek } from "@/api/animes";
import { fetchFavorites, fetchWatchlist } from "@/api/users";
import { SOCIAL } from "@/config/social";
import { getWifiOnly, setWifiOnly } from "@/lib/appPrefs";
import { PLAN_NAME, untilLabel, useEntitlements, type PlanId } from "@/lib/entitlements";
import { fmtSize } from "@/lib/fileSize";
import { announceLimit } from "@/lib/limits";
import { listVideos } from "@/lib/offlineDb";
import { Link, useNavigate } from "@/lib/router";
import { useAuthStore } from "@/stores/auth";
import type { Anime } from "@/types";
import { Navbar } from "../AppBar";
import { downloadsLeft } from "../PlaybackGate";
import { ProfileEditor } from "../ProfileEditor";
import { PerkIcon } from "../art/PerkIcon";
import { ShareScene } from "../art/ShareScene";
import { ProfileAvatar, avatarUrl } from "../art/avatars";
import { artUrl } from "../art/img";
import { openOutside } from "../lib/api";
import { DAILY_LIMIT } from "../lib/downloadRules";
import { usePrefs } from "../lib/prefs";
import { useProfiles } from "../lib/profiles";
import { THEMES, useTheme } from "../lib/theme";
import { ArchRail, ChartList, Section, StageRail, WallRail } from "../rails";
import { Switch, cta } from "../ui";

type Ref = { id: number; anime: Anime };
type Icon = ComponentType<{ className?: string }>;

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <motion.section initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ type: "spring", stiffness: 190, damping: 25 }} className="mt-9">
    <h2 className="font-display font-black text-[22px] tracking-[-.5px]">{title}</h2>
    <div className="mt-3 rounded-[28px] bg-surface border border-border divide-y divide-border px-5">{children}</div>
  </motion.section>
);
function Line({ label, value, to, onClick, danger, icon: I }: { label: string; value?: string; to?: string; onClick?: () => void; danger?: boolean; icon?: Icon }) {
  const inner = <>{I && <I className={`shrink-0 w-[22px] h-[22px] ${danger ? "text-destructive" : "text-primary"}`} />}<span className={`flex-1 min-w-0 font-bold text-[16px] ${danger ? "text-destructive" : ""}`}>{label}</span>{value && <span className="text-[14px] font-semibold text-muted-foreground max-w-[55%] text-right leading-snug">{value}</span>}{(to || onClick) && !danger && <ChevronRight className="shrink-0 w-5 h-5 text-muted-foreground" />}</>;
  const cls = "w-full min-h-[62px] py-2 flex items-center gap-4 text-left active:opacity-60 transition-opacity";
  if (to) return <Link to={to} className={cls}>{inner}</Link>;
  return onClick ? <button onClick={onClick} className={cls}>{inner}</button> : <div className={cls}>{inner}</div>;
}

/** Le plan : compteur du jour en gratuit et Pro, date de fin quand il est payé. */
function PlanCard({ plan, until }: { plan: PlanId; until: string | null }) {
  const left = downloadsLeft();
  const max = DAILY_LIMIT[plan];
  const part = Number.isFinite(max) ? left / max : 1;
  return (
    <Link to="/plans" className={`relative block overflow-hidden rounded-[30px] p-6 active:scale-[.98] transition-transform ${plan === "free" ? "bg-surface border border-primary/50" : "bg-primary text-primary-foreground"}`}>
      <span className="absolute -right-5 -bottom-7 opacity-15"><PerkIcon id="crown" size={150} /></span>
      <span className="relative flex items-center gap-5">
        <span className="relative shrink-0 w-[76px] h-[76px] grid place-items-center">
          <svg viewBox="0 0 76 76" className="absolute inset-0 -rotate-90" aria-hidden="true"><circle cx="38" cy="38" r="33" fill="none" stroke="currentColor" strokeOpacity=".18" strokeWidth="7" /><motion.circle cx="38" cy="38" r="33" fill="none" stroke={plan === "free" ? "var(--primary)" : "currentColor"} strokeWidth="7" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: Math.max(0.001, part) }} transition={{ duration: 1, delay: 0.25, ease: "easeOut" }} /></svg>
          {Number.isFinite(left) ? <span className="font-display font-black text-[26px] tabular-nums">{left}</span> : <PerkIcon id="infinity" size={34} />}
        </span>
        <span className="min-w-0"><span className="block font-display font-black text-[24px] leading-tight tracking-[-.6px]">Plan {PLAN_NAME[plan]}</span><span className="block mt-1 text-[14.5px] font-semibold opacity-85">{Number.isFinite(left) ? `téléchargement${left > 1 ? "s" : ""} encore possible${left > 1 ? "s" : ""} aujourd'hui` : "Téléchargements illimités"}</span>{until && <span className="block mt-0.5 text-[14px] font-medium opacity-85">Jusqu'au {untilLabel(until)}</span>}</span>
      </span>
      {plan !== "mage" && <span className="relative mt-5 flex items-center justify-between border-t border-current/15 pt-4 font-extrabold text-[15.5px]">{plan === "free" ? "Lever les limites" : "Passer à Mage"}<ArrowRight className="w-5 h-5" /></span>}
    </Link>
  );
}

export default function AppAccount() {
  const nav = useNavigate();
  const { user, isAuthenticated, isAdmin, logout } = useAuthStore();
  const { current, ask, reset, offline } = useProfiles();
  const prefs = usePrefs();
  const [edit, setEdit] = useState(false);
  const [wifi, setWifi] = useState(getWifiOnly);
  const [stock, setStock] = useState("");
  const [saved, setSaved] = useState(0);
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
    if (id !== "default" && !limits.appIcons) { announceLimit("icons"); return; }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ok = (window as any).MagiNative?.setAppIcon?.(id);
    if (ok) { setIcon(id); toast.success("Icône changée. Le lanceur peut mettre quelques secondes."); }
    else toast.error("Cette icône n'est pas disponible dans cette version.");
  };
  const list = useQuery<Ref[]>({ queryKey: ["watchlist-app"], queryFn: () => fetchWatchlist(), enabled: isAuthenticated });
  const favs = useQuery<Ref[]>({ queryKey: ["favorites"], queryFn: fetchFavorites, enabled: isAuthenticated });
  const top = useQuery({ queryKey: ["top-week"], queryFn: fetchTopWeek, staleTime: 300_000 });
  const reco = useQuery({ queryKey: ["top-rated"], queryFn: fetchTopRated, staleTime: 300_000 });
  useEffect(() => { listVideos().then((v) => { setSaved(v.length); setStock(v.length ? `${v.length}, ${fmtSize(v.reduce((n, x) => n + x.size, 0))}` : "Aucun"); }).catch(() => setStock("")); }, []);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const version = Number((window as any).MagiNative?.appVersion?.() ?? 0);

  const photo = avatarUrl(current?.avatar, user?.username);
  const [tab, setTab] = useState<"liste" | "reglages">("liste");
  const empty = !list.data?.length && !favs.data?.length;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <header className="relative overflow-hidden px-5 pb-2" style={{ paddingTop: "calc(env(safe-area-inset-top,0px) + 92px)" }}>
        {photo && <motion.img key={photo} src={photo} alt="" initial={{ opacity: 0, scale: 1.5 }} animate={{ opacity: 0.5, scale: 1.25 }} transition={{ duration: 0.9 }} className="absolute inset-0 w-full h-full object-cover blur-3xl" />}
        <div className="absolute inset-0 bg-linear-to-t from-background via-background/65 to-background/20" />
        <div className="relative flex items-center gap-5">
          <motion.button initial={{ scale: 0.7, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 240, damping: 15 }} onClick={() => (isAuthenticated ? (current && !offline ? setEdit(true) : ask()) : nav("/auth"))} aria-label="Changer ma photo" className="relative shrink-0 active:scale-95">
            <ProfileAvatar id={current?.avatar} seed={user?.username} size={116} className="ring-4 ring-primary" />
            <span className="absolute -bottom-1 -right-1 w-11 h-11 rounded-full bg-foreground text-background grid place-items-center border-4 border-background"><Pencil className="w-4 h-4" /></span>
          </motion.button>
          <motion.div initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 }} className="min-w-0 flex-1">
            <h1 className="font-display font-black text-[34px] leading-[1.02] tracking-[-1.3px] line-clamp-2 break-words">{isAuthenticated ? (current?.name ?? user?.username) : "Salut, toi."}</h1>
            <button onClick={isAuthenticated ? ask : () => nav("/auth")} className="mt-3 h-10 px-4 rounded-full bg-background/60 border border-foreground/25 font-bold text-[14px] flex items-center gap-2 active:scale-95 transition-transform"><Users className="w-4 h-4" />{isAuthenticated ? "Changer de profil" : "Me connecter"}</button>
          </motion.div>
        </div>
        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 190, damping: 24, delay: 0.12 }} className="relative mt-7"><PlanCard plan={plan} until={until} /></motion.div>
        <div className="relative mt-3 grid grid-cols-3 gap-3">
          {([["Ma liste", list.data?.length ?? 0, Bookmark, () => setTab("liste")], ["Favoris", favs.data?.length ?? 0, Heart, () => setTab("liste")], ["Hors ligne", saved, CloudDownload, () => nav("/telechargements")]] as [string, number, Icon, () => void][]).map(([label, n, I, go]) => (
            <button key={label} onClick={go} className="rounded-[24px] bg-surface/85 border border-border p-4 text-left active:scale-95 transition-transform"><I className="w-5 h-5 text-primary" /><span className="block mt-3 font-display font-black text-[26px] leading-none tabular-nums">{n}</span><span className="block mt-1.5 text-[13px] font-semibold text-muted-foreground">{label}</span></button>
          ))}
        </div>
      </header>

      <div className="sticky z-30 px-5 py-3 bg-background/92 backdrop-blur-xl" style={{ top: "calc(env(safe-area-inset-top,0px) + 60px)" }}>
        <div role="tablist" className="grid grid-cols-2 p-1 rounded-full bg-surface-2">
          {([["liste", "Mes titres"], ["reglages", "Réglages"]] as const).map(([t, l]) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`relative h-12 rounded-full font-extrabold text-[15.5px] transition-colors ${tab === t ? "text-background" : "text-foreground/75"}`}>{tab === t && <motion.span layoutId="me-tab" transition={{ type: "spring", stiffness: 420, damping: 34 }} className="absolute inset-0 rounded-full bg-foreground" />}<span className="relative">{l}</span></button>)}
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {tab === "liste" ? (
          <motion.div key="liste" initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.2 }} className="-mt-6">
            {empty && <div className="mx-5 mt-12 rounded-[30px] border border-dashed border-border p-6"><h2 className="font-display font-black text-[23px]">Rien de gardé pour l'instant.</h2><p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">Touche « Ma liste » ou « J'adore » sur une fiche : le titre arrive ici.</p><Link to="/catalogue" className="mt-4 inline-flex items-center gap-2 h-11 font-extrabold text-primary">Explorer le catalogue<ArrowRight className="w-5 h-5" /></Link></div>}
            {!!list.data?.length && <Section title="Ma liste"><WallRail items={list.data.map((r) => r.anime)} /></Section>}
            {!!favs.data?.length && <Section title="Mes coups de cœur"><ArchRail items={favs.data.map((r) => r.anime)} /></Section>}
            {!!reco.data?.length && <Section title="On parie que tu vas aimer"><StageRail items={reco.data.slice(0, 10)} /></Section>}
            {!!top.data?.length && <Section title="Ce que tout le monde regarde"><ChartList items={top.data} /></Section>}
          </motion.div>
        ) : (
          <motion.div key="reglages" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 30 }} transition={{ duration: 0.2 }} className="px-5 -mt-3">
            <Group title="Abonnement">
              <Line icon={Crown} label="Mon plan" value={paid ? `${PLAN_NAME[plan]}, jusqu'au ${untilLabel(until)}` : "Gratuit"} to="/plans" />
              <Line icon={KeyRound} label="J'ai un code" to="/code" />
            </Group>
            <Group title="Apparence">
              <div className="py-5 grid grid-cols-3 gap-3">
                {THEMES.map((t) => {
                  const locked = t.id !== "sombre" && !limits.themes;
                  const on = (limits.themes ? theme.theme : "sombre") === t.id;
                  return (
                    <button key={t.id} aria-pressed={on} onClick={() => { if (locked) { announceLimit("themes"); return; } theme.set(t.id); }} className={`relative rounded-[20px] p-2 text-left border-2 active:scale-95 transition-transform ${on ? "border-primary" : "border-border"}`}>
                      <span className="block h-16 rounded-[14px] overflow-hidden" style={{ background: t.swatch[0] }}><span className="block h-full w-full" style={{ background: `linear-gradient(135deg, transparent 62%, ${t.swatch[1]} 62%)` }} /></span>
                      <span className="mt-2 mb-0.5 block font-bold text-[13.5px] leading-tight">{t.name}</span>
                      {locked && <span className="absolute top-3.5 right-3.5 w-7 h-7 rounded-full bg-background/80 grid place-items-center"><Lock className="w-3.5 h-3.5" /></span>}
                    </button>
                  );
                })}
              </div>
            </Group>
            {nativeIcons && iconChoices.length > 0 && (
              <Group title="Icône de l'app">
                <div className="py-5 flex gap-3 overflow-x-auto no-scrollbar">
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
            <Group title="Téléchargements"><Line icon={CloudDownload} label="Mes épisodes" value={stock} to="/telechargements" /><Switch on={wifi} onChange={(v) => { setWifi(v); setWifiOnly(v); }} label="Wi-Fi seulement" hint="Les téléchargements attendent le Wi-Fi." /></Group>
            <Group title="Ambiance"><Switch on={prefs.intro} onChange={(v) => prefs.set("intro", v)} label="Intro à l'ouverture" hint="Touche l'écran pour la passer." /><Switch on={prefs.pranks} onChange={(v) => prefs.set("pranks", v)} label="Les blagues de Bouh" hint={prefs.pranks ? "Il passe la tête de temps en temps." : "Il boude dans son coin."} /></Group>
            <Group title="Quoi de neuf"><Line icon={Bell} label="Notifications" to="/notifications" /><Line icon={CalendarDays} label="Calendrier des sorties" to="/calendrier" /><Line icon={BadgePlus} label="Demander un titre" to="/catalogue" /><Line icon={Sparkles} label="La communauté" onClick={() => window.dispatchEvent(new Event("magi:open-community"))} /></Group>

            <section className="magi-share mt-9 rounded-[30px] p-6 overflow-hidden">
              <ShareScene /><h2 className="mt-4 font-display font-black text-[30px] leading-[1.05] tracking-[-1px]">Fais tourner l'app.<br />Pas les spoilers.</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-foreground/80">Envoie le fichier directement à ta bande, même par Bluetooth.</p>
              <button onClick={() => { const native = (window as unknown as { MagiNative?: { shareApk?: () => void } }).MagiNative; if (native?.shareApk) native.shareApk(); else toast.info("Le partage du fichier APK est disponible dans l'application Android installée."); }} className={`${cta} mt-5`}><Send className="w-5 h-5" />Envoyer le fichier</button>
              <div className="mt-3 grid grid-cols-3 gap-2">{[{ label: "Telegram", url: SOCIAL.telegram, Icon: Send }, { label: "WhatsApp", url: SOCIAL.whatsapp, Icon: MessageCircle }, { label: "Facebook", url: SOCIAL.facebook, Icon: Facebook }].filter((x) => x.url).map(({ label, url, Icon }) => <button key={label} onClick={() => openOutside(url)} className="h-20 rounded-[20px] bg-background/60 border border-border flex flex-col items-center justify-center gap-2 text-[13px] font-bold active:scale-95 transition-transform"><Icon className="w-6 h-6 text-primary" />{label}</button>)}</div>
            </section>

            <Group title="Compte et infos">
              {isAdmin && <Line icon={ShieldCheck} label="Administration" to="/admin" />}
              <Line icon={FileText} label="Mentions légales" to="/legal" /><Line icon={Mail} label="Nous écrire" to="/contact" /><Line icon={HandHeart} label="Soutenir MagiStream" to="/don" />
              {version > 0 && <Line icon={Info} label="Version" value={String(version)} />}
              {isAuthenticated && <Line icon={LogOut} label="Se déconnecter" danger onClick={() => { logout(); reset(); nav("/"); }} />}
            </Group>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="h-36" />
      {edit && current && <ProfileEditor profile={current} onClose={() => setEdit(false)} />}
    </div>
  );
}
