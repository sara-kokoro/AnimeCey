/** Téléchargements, refaits : ce qui arrive en haut, la bibliothèque en dessous, lecture plein écran. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Play, RotateCcw, Trash2, Wifi, X, CloudDownload, HardDrive, Layers, Search, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Link } from "@/lib/router";
import { AdSlot } from "@/components/ads/AdSlot";
import { ServCeyPlayer } from "../player/ServCeyPlayer";
import { Stage } from "../player/Stage";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { getWifiOnly, setWifiOnly } from "@/lib/appPrefs";
import { getCover, removeCover } from "@/lib/covers";
import { compareEpisodes } from "@/lib/downloadOrder";
import { useEntitlements } from "@/lib/entitlements";
import { fmtSize } from "@/lib/fileSize";
import { deleteVideo, getPlaybackUrl, listVideos, type OfflineVideo } from "@/lib/offlineDb";
import { useDownloadsStore, type DownloadTask } from "@/stores/downloads";
import { downloadsLeft } from "../PlaybackGate";
import { displaySeason } from "../lib/downloadRules";
import { PremiumHint } from "../PremiumHint";
import { Navbar } from "../AppBar";
import { Fox } from "../art/Mascots";
import { Empty, Img, Switch, cta } from "../ui";

const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? "s" : ""}`;
const posOf = (id: number) => { try { return Number(localStorage.getItem(`servcey:pos:offline-${id}`)) || 0; } catch { return 0; } };
const clock = (s: number) => `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, "0")}`;

function Ring({ value, size = 108 }: { value: number; size?: number }) {
  const r = 44;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden="true">
      <circle cx="50" cy="50" r={r} fill="none" stroke="var(--border)" strokeWidth="6" />
      <motion.circle cx="50" cy="50" r={r} fill="none" stroke="var(--primary)" strokeWidth="6" strokeLinecap="round" strokeDasharray={c} initial={false} animate={{ strokeDashoffset: c * (1 - value / 100) }} transition={{ ease: "linear", duration: 0.5 }} />
    </svg>
  );
}

function Now({ task, waiting, onCancel }: { task: DownloadTask; waiting: number; onCancel: () => void }) {
  return (
    <motion.section layout initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} className="rounded-[28px] bg-surface border border-border p-5 flex items-center gap-4" aria-label="Téléchargement en cours">
      <div className="relative shrink-0 w-[108px] h-[108px] grid place-items-center"><Ring value={task.progress} /><Fox size={68} pose="box" eyes="happy" /></div>
      <div className="min-w-0 flex-1">
        <p className="font-display font-black text-[40px] leading-none tracking-[-2px] tabular-nums" role="status">{task.progress}<span className="text-[22px] tracking-normal text-muted-foreground"> %</span></p>
        <h2 className="mt-2 font-extrabold leading-snug line-clamp-2">{task.animeTitle}</h2>
        <p className="text-[13.5px] text-muted-foreground font-medium">{displaySeason(task.seasonLabel)} · Épisode {task.episodeNumber}{waiting ? `, puis ${plural(waiting, "autre")}` : ""}</p>
        <button onClick={onCancel} className="mt-1 -ml-2 h-10 px-2 font-bold text-[14px] text-foreground/80">Annuler</button>
        <Link to="/plans" className="block mt-1 text-[13px] font-bold text-primary">Pro : 30/jour · Mage : illimité. Découvrir →</Link>
      </div>
    </motion.section>
  );
}

interface Group { id: number; title: string; items: OfflineVideo[]; size: number; cover?: string | null }

export default function AppDownloads() {
  const { limits, plan } = useEntitlements();
  const [query, setQuery] = useState("");
  const [videos, setVideos] = useState<OfflineVideo[] | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [tab, setTab] = useState("");
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<Set<number> | null>(null);
  const [confirm, setConfirm] = useState<number[] | null>(null);
  const [wifi, setWifi] = useState(getWifiOnly);
  const [playing, setPlaying] = useState<{ v: OfflineVideo; url: string } | null>(null);
  const release = useRef<() => void>(() => undefined);
  const { tasks, removeTask, retryTask } = useDownloadsStore();
  const doneKey = tasks.map((t) => `${t.episodeId}${t.status}`).join();

  const refresh = useCallback(async () => setVideos(await listVideos().catch(() => [])), []);
  useEffect(() => { void refresh(); }, [refresh, doneKey]);
  useEffect(() => () => release.current(), []);

  const groups = useMemo<Group[]>(() => {
    const m = new Map<number, OfflineVideo[]>();
    for (const v of videos ?? []) m.set(v.animeId, [...(m.get(v.animeId) ?? []), v]);
    return [...m].map(([id, items]) => ({ id, title: items[0].animeTitle, items: [...items].sort(compareEpisodes), size: items.reduce((n, v) => n + v.size, 0), cover: getCover(id) ?? items[0].thumbnailUrl }));
  }, [videos]);
  const open = groups.find((g) => g.id === openId) ?? null;
  const seasons = [...new Set(open?.items.map((v) => displaySeason(v.seasonLabel)) ?? [])];
  const current = seasons.includes(tab) ? tab : seasons[0];
  const shown = open?.items.filter((v) => displaySeason(v.seasonLabel) === current) ?? [];
  const active = tasks.find((t) => t.status === "downloading") ?? tasks.find((t) => t.status === "pending");
  const waiting = tasks.filter((t) => t.status === "pending" && t !== active);
  const failed = tasks.filter((t) => t.status === "error");
  const total = groups.reduce((n, g) => n + g.size, 0);

  const play = async (v: OfflineVideo) => {
    release.current();
    try {
      const r = await getPlaybackUrl(v);
      release.current = r.release;
      setOpenId(null);
      setPlaying({ v, url: r.url });
    } catch { toast.error("Ce fichier est abîmé. Supprime-le et reprends-le."); }
  };
  const stop = () => { release.current(); release.current = () => undefined; setPlaying(null); };
  const around = (v: OfflineVideo, step: number) => { const l = groups.find((g) => g.id === v.animeId)?.items.filter((x) => x.language === v.language) ?? []; return l[l.findIndex((x) => x.episodeId === v.episodeId) + step]; };
  const nextOf = (v: OfflineVideo) => around(v, 1);
  const wipe = async (ids: number[]) => {
    try {
      for (const id of ids) await deleteVideo(id);
      const left = await listVideos();
      for (const g of groups) if (!left.some((v) => v.animeId === g.id)) removeCover(g.id);
      setVideos(left);
      toast.success(ids.length > 1 ? `${ids.length} épisodes supprimés.` : "Épisode supprimé.");
    } catch { toast.error("La suppression n'a pas marché. Réessaie."); void refresh(); }
    setConfirm(null);
    setPicked(null);
  };
  const tick = (id: number) => setPicked((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const freed = (videos ?? []).filter((v) => confirm?.includes(v.episodeId)).reduce((n, v) => n + v.size, 0);
  const filteredGroups = groups.filter((g) => g.title.toLocaleLowerCase("fr").includes(query.trim().toLocaleLowerCase("fr")));
  const shownPage = shown.slice(page * 12, (page + 1) * 12);
  const empty = videos !== null && !groups.length && !tasks.some((t) => t.status !== "done");

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="px-5 pb-36" style={{ paddingTop: "calc(env(safe-area-inset-top,0px) + 80px)" }}>
        <h1 className="font-display font-black text-[42px] leading-none tracking-[-1.6px]">Hors ligne</h1>
        <p className="mt-3 text-[15.5px] text-muted-foreground font-medium">{groups.length ? `${plural(videos!.length, "épisode")} dans la poche, ${fmtSize(total)}.` : "Prends tes épisodes avec toi, même sans réseau."}</p>

        <div className="magi-library-pass mt-5 rounded-[26px] p-5"><div className="flex items-center gap-3"><span className="w-12 h-12 rounded-2xl bg-primary/15 text-primary grid place-items-center"><ShieldCheck /></span><div><p className="text-[11px] tracking-[2px] uppercase font-black text-primary">Ton cinéma, partout</p><p className="mt-1 font-display font-extrabold text-lg">Sans réseau. Sans publicité.</p></div></div><div className="mt-4 flex gap-2 flex-wrap"><span className="magi-pill"><Layers className="w-4 h-4" />{plural(groups.length, "titre")}</span><span className="magi-pill"><HardDrive className="w-4 h-4" />{fmtSize(total)}</span></div><p className="mt-4 text-sm text-foreground/80">{plan === "mage" ? "Téléchargements illimités" : `${downloadsLeft()} téléchargement(s) restant(s) aujourd’hui`} · reset à 00:00 UTC.</p></div>
        <div className="mt-5"><PremiumHint text="Choisis jusqu’à 5 épisodes en gratuit. Pro et Mage : sélections illimitées, sans pub avant chaque téléchargement." /></div>
        {videos === null && <div role="status" className="mt-6 p-5 rounded-2xl bg-surface font-bold">Un instant, ta bibliothèque arrive…</div>}
        {groups.length > 0 && <label className="mt-6 flex items-center gap-3 rounded-2xl bg-surface border border-border px-4"><Search className="shrink-0 w-5 h-5 text-primary" /><input aria-label="Rechercher mes téléchargements" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Retrouve un titre…" className="min-w-0 w-full h-13 bg-transparent outline-hidden" /></label>}
        {groups.length > 0 && !filteredGroups.length && <p className="mt-6 text-center font-bold">Aucun titre ne correspond à ta recherche.</p>}
        <div className="mt-6 space-y-3">
          <AnimatePresence>{active && <Now key="now" task={active} waiting={waiting.length} onCancel={() => removeTask(active.episodeId)} />}</AnimatePresence>
          {failed.map((t) => (
            <motion.div layout key={t.episodeId} className="rounded-[22px] border border-highlight/50 bg-highlight/10 p-4">
              <p className="font-extrabold leading-snug">{t.animeTitle}, {t.seasonLabel}, épisode {t.episodeNumber}</p>
              <p className="mt-1 text-[13.5px] leading-snug text-foreground/75">{t.error ?? "Le téléchargement s'est arrêté."}</p>
              <div className="mt-3 flex gap-2"><button onClick={() => retryTask(t.episodeId)} className="h-11 px-5 rounded-full bg-primary text-primary-foreground font-extrabold flex items-center gap-2"><RotateCcw className="w-4 h-4" />Reprendre</button><button onClick={() => removeTask(t.episodeId)} className="h-11 px-4 font-bold">Laisser tomber</button></div>
            </motion.div>
          ))}
          {waiting.length > 0 && (
            <details className="rounded-[22px] bg-surface border border-border">
              <summary className="px-4 h-14 flex items-center font-extrabold cursor-pointer">{plural(waiting.length, "épisode")} en attente</summary>
              <ul className="px-4 pb-2 divide-y divide-border">{waiting.map((t) => <li key={t.episodeId} className="flex items-center gap-3 py-2"><span className="flex-1 min-w-0 truncate font-semibold text-[15px]">{t.animeTitle}, {t.seasonLabel}, ép. {t.episodeNumber}</span><button onClick={() => removeTask(t.episodeId)} aria-label={`Retirer l'épisode ${t.episodeNumber}`} className="w-11 h-11 grid place-items-center"><X className="w-5 h-5" /></button></li>)}</ul>
            </details>
          )}
        </div>

        {empty && <Empty pose="box" eyes="sad" title="Mon carton est vide." text="Touche « Télécharger » sur un épisode disponible, je m'occupe du transport."><Link to="/catalogue" className={cta}>Remplir le carton</Link></Empty>}

        {groups.length > 0 && (
          <div className="mt-9 space-y-7">
            {filteredGroups.map((g, i) => (
              <motion.button layout key={g.id} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 6) * 0.05 }} onClick={() => { setPicked(null); setTab(""); setPage(0); setOpenId(g.id); }} className="block w-full text-left active:scale-[.98] transition-transform">
                <div className="relative pt-3">
                  {g.items.length > 1 && <><span className="absolute top-0 inset-x-8 h-10 rounded-t-[20px] bg-surface-2/70" /><span className="absolute top-1.5 inset-x-4 h-10 rounded-t-[22px] bg-border" /></>}
                  <div className="relative aspect-video rounded-[24px] overflow-hidden bg-surface">
                    <Img src={g.cover} className="absolute inset-0 w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/10 to-transparent" />
                    <div className="absolute bottom-0 inset-x-0 p-4 flex items-end gap-3">
                      <div className="flex-1 min-w-0"><h2 className="font-display font-black text-[24px] leading-tight tracking-[-.5px] line-clamp-2">{g.title}</h2><p className="mt-0.5 text-[14px] font-semibold text-foreground/80">{plural(new Set(g.items.map((v) => displaySeason(v.seasonLabel))).size, "saison")} · {plural(g.items.length, "épisode")} · {fmtSize(g.size)}</p></div>
                      <span className="shrink-0 w-14 h-14 rounded-full bg-primary text-primary-foreground grid place-items-center"><Play className="w-6 h-6 fill-current ml-0.5" /></span>
                    </div>
                  </div>
                </div>
              </motion.button>
            ))}
          </div>
        )}

        <div className="mt-9 rounded-[22px] bg-surface border border-border px-4 flex items-center gap-3"><Wifi className="shrink-0 w-6 h-6 text-primary" /><div className="flex-1"><Switch on={wifi} onChange={(v) => { setWifi(v); setWifiOnly(v); }} label="Wi-Fi seulement" hint="Je ne touche pas à ton forfait mobile." /></div></div>
        <AdSlot slot="downloads" className="mt-6" />
      </main>

      {/* Les épisodes d'un titre */}
      <Drawer open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <DrawerContent className="z-[70] bg-surface rounded-t-[30px] max-h-[88dvh]">
          {open && (
            <>
              <div className="px-5 pt-4 pb-3 flex items-start gap-3">
                <div className="flex-1 min-w-0"><DrawerTitle className="font-display font-black text-[25px] leading-tight tracking-[-.6px]">{open.title}</DrawerTitle><DrawerDescription className="mt-1 text-[14px] font-medium">{plural(open.items.length, "épisode")}, {fmtSize(open.size)}</DrawerDescription></div>
                <button onClick={() => setPicked(picked ? null : new Set())} className="shrink-0 h-11 px-4 rounded-full border border-border font-extrabold text-[14px]">{picked ? "Terminé" : "Choisir"}</button>
              </div>
              {seasons.length > 0 && <div className="shrink-0 px-5 pb-2 flex gap-2 overflow-x-auto no-scrollbar">{seasons.map((x) => <button key={x} aria-pressed={x === current} onClick={() => { setTab(x); setPage(0); }} className={`shrink-0 h-11 px-5 rounded-full font-extrabold ${x === current ? "bg-primary text-primary-foreground" : "border border-border"}`}>{x}</button>)}</div>}
              <ul className="overflow-y-auto px-5 pb-6 divide-y divide-border">
                {shownPage.map((v) => {
                  const pos = posOf(v.episodeId);
                  const on = picked?.has(v.episodeId);
                  return (
                    <li key={v.episodeId}>
                                            <button onClick={() => (picked ? tick(v.episodeId) : void play(v))} aria-pressed={picked ? on : undefined} className="w-full flex items-center gap-4 py-3.5 text-left">
                        <span className={`shrink-0 w-13 h-13 rounded-full grid place-items-center ${picked ? (on ? "bg-highlight" : "border-2 border-border") : "bg-primary text-primary-foreground"}`}>{picked ? on && <Check /> : <Play className="w-5 h-5 fill-current ml-0.5" />}</span>
                        <span className="flex-1 min-w-0"><span className="block font-extrabold text-[17px]">Épisode {v.episodeNumber}</span><span className="block text-[13.5px] text-muted-foreground font-medium">{pos > 20 ? `Reprendre à ${clock(pos)}` : `${displaySeason(v.seasonLabel)}, ${v.language}, ${fmtSize(v.size)}`}</span></span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {shown.length > 12 && <div className="px-5 pb-3 flex items-center justify-between gap-3"><button disabled={page === 0} onClick={() => setPage((n) => n - 1)} className="h-11 px-4 rounded-full border border-border font-bold disabled:opacity-30">← Précédents</button><span className="text-xs font-bold">{page + 1}/{Math.ceil(shown.length / 12)}</span><button disabled={(page + 1) * 12 >= shown.length} onClick={() => setPage((n) => n + 1)} className="h-11 px-4 rounded-full bg-primary text-primary-foreground font-bold disabled:opacity-30">Suivants →</button></div>}
              {picked && (
                <div className="px-5 pt-3 border-t border-border flex gap-3" style={{ paddingBottom: "calc(env(safe-area-inset-bottom,0px) + 16px)" }}>
                  <button onClick={() => setPicked(picked.size === open.items.length ? new Set() : new Set(open.items.map((v) => v.episodeId)))} className="h-13 px-5 rounded-2xl border border-border font-extrabold">{picked.size === open.items.length ? "Aucun" : "Tous"}</button>
                  <button disabled={!picked.size} onClick={() => setConfirm([...picked])} className="flex-1 h-13 rounded-2xl bg-highlight text-highlight-foreground font-extrabold flex items-center justify-center gap-2 disabled:opacity-40"><Trash2 className="w-5 h-5" />Supprimer{picked.size ? ` (${picked.size})` : ""}</button>
                </div>
              )}
            </>
          )}
        </DrawerContent>
      </Drawer>

      <Drawer open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <DrawerContent className="z-[75] bg-surface rounded-t-[30px] px-5" style={{ paddingBottom: "calc(env(safe-area-inset-bottom,0px) + 20px)" }}>
          <DrawerTitle className="mt-6 font-display font-black text-[25px] text-center">On fait de la place ?</DrawerTitle>
          <DrawerDescription className="mt-2 text-center text-[15px]">{plural(confirm?.length ?? 0, "épisode")} en moins, {fmtSize(freed)} de libérés. Il faudra du réseau pour les reprendre.</DrawerDescription>
          <button onClick={() => confirm && void wipe(confirm)} className="mt-6 h-14 rounded-2xl bg-highlight text-highlight-foreground font-extrabold">Supprimer</button>
          <button onClick={() => setConfirm(null)} className="mt-1 h-12 font-bold">Non, je les garde</button>
        </DrawerContent>
      </Drawer>

      {playing && (
        <div className="fixed inset-0 z-[90] bg-background flex flex-col overflow-y-auto pt-24 pb-10" role="dialog" aria-label={playing.v.animeTitle}>
          <button onClick={stop} aria-label="Fermer le lecteur" className="absolute left-4 z-10 w-12 h-12 rounded-full bg-surface/90 grid place-items-center" style={{ top: "calc(env(safe-area-inset-top,0px) + 14px)" }}><X /></button>
          <Stage className="shrink-0"><ServCeyPlayer poster={playing.v.thumbnailUrl} key={playing.v.episodeId} src={playing.url} title={playing.v.animeTitle} subtitle={`${displaySeason(playing.v.seasonLabel)}, épisode ${playing.v.episodeNumber}`} storageKey={`offline-${playing.v.episodeId}`} resume={limits.resumeDownloads} resumeRewind={5} hasNext={!!nextOf(playing.v)} onNext={() => { const n = nextOf(playing.v); if (n) void play(n); }} /></Stage>
          <div className="px-5 pt-5"><h2 className="font-display font-black text-[24px] leading-tight">{playing.v.animeTitle}</h2><p className="mt-1 text-muted-foreground font-medium">{displaySeason(playing.v.seasonLabel)} · Épisode {playing.v.episodeNumber} · {playing.v.language}</p><span className="inline-flex mt-3 gap-2 items-center text-xs text-primary font-bold"><ShieldCheck className="w-4 h-4" />Fichier téléchargé : aucune publicité</span></div>
          <div className="px-5 mt-4 flex gap-3">{[[-1, "← Précédent"], [1, "Suivant →"]].map(([step, label]) => { const n = around(playing.v, step as number); return <button key={label} disabled={!n} onClick={() => n && void play(n)} className="flex-1 h-13 rounded-2xl border border-border font-extrabold disabled:opacity-30">{label}</button>; })}</div>
          <ul className="px-5 mt-4 space-y-2">{(groups.find((g) => g.id === playing.v.animeId)?.items ?? []).filter((v) => displaySeason(v.seasonLabel) === displaySeason(playing.v.seasonLabel) && v.language === playing.v.language).map((v) => <li key={v.episodeId}><button onClick={() => void play(v)} className={`w-full h-14 px-4 rounded-2xl text-left font-extrabold ${v.episodeId === playing.v.episodeId ? "bg-primary text-primary-foreground" : "bg-surface"}`}>Épisode {v.episodeNumber}</button></li>)}</ul>
        </div>
      )}
    </div>
  );
}
