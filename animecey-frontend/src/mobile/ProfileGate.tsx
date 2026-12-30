import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Crown, Pencil, Plus, WifiOff } from "lucide-react";
import { useNavigate } from "@/lib/router";
import { useAuthStore } from "@/stores/auth";
import { useEntitlements } from "@/lib/entitlements";
import { Fox, Ghost, Pair } from "./art/Mascots";
import { ProfileAvatar } from "./art/avatars";
import { ProfileEditor } from "./ProfileEditor";
import { useProfiles, type Profile } from "./lib/profiles";

const WELCOME = "magi:welcomed";

function Backdrop() {
  return (
    <svg className="absolute inset-x-0 bottom-0 w-full h-[46%]" viewBox="0 0 400 380" preserveAspectRatio="none" aria-hidden="true">
      <defs><radialGradient id="gl" cx=".5" cy="1.05" r=".95"><stop offset="0" stopColor="var(--primary)" stopOpacity=".5" /><stop offset="1" stopColor="var(--primary)" stopOpacity="0" /></radialGradient></defs>
      <rect width="400" height="380" fill="url(#gl)" />
      {[150, 230, 310].map((r) => <ellipse key={r} cx="200" cy="400" rx={r} ry={r * 0.85} fill="none" stroke="var(--primary)" strokeOpacity=".22" />)}
    </svg>
  );
}

/** Première ouverture sans compte : les mascottes se présentent. */
export function Welcome({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const leave = (to?: string) => {
    try { localStorage.setItem(WELCOME, "1"); } catch { /* sans effet */ }
    onClose();
    if (to) navigate(to);
  };
  return (
    <div className="fixed inset-0 z-[80] bg-background flex flex-col overflow-hidden px-6" style={{ paddingBottom: "calc(env(safe-area-inset-bottom,0px) + 28px)" }}>
      <Backdrop />
      <div className="relative flex-1 flex items-end justify-center pb-6">
        <Pair name="bienvenue" size={330}>
          <motion.div initial={{ x: -80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 160, damping: 18 }}><Fox size={176} /></motion.div>
          <motion.div initial={{ y: -90, opacity: 0 }} animate={{ y: -34, opacity: 1 }} transition={{ delay: 0.35, type: "spring", stiffness: 140, damping: 14 }} className="-ml-6"><Ghost size={140} /></motion.div>
        </Pair>
      </div>
      <div className="relative">
        <h1 className="font-display font-black text-[40px] leading-[1.02] tracking-[-1.5px]">Salut, moi c'est Maki.</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-foreground/80">Je te guide. Lui, c'est Bouh : il fait des blagues et il a mangé tes popcorns. Désolé d'avance.</p>
        <button onClick={() => leave("/auth")} className="mt-7 w-full h-14 rounded-2xl bg-primary text-primary-foreground font-extrabold text-[16px] active:scale-[.98] transition-transform">Me connecter</button>
        <button onClick={() => leave("/auth")} className="mt-2 w-full h-12 font-bold text-foreground/80">Créer mon compte gratuit</button>
      </div>
    </div>
  );
}
export const needsWelcome = () => {
  try { return localStorage.getItem(WELCOME) !== "1"; } catch { return false; }
};

export function ProfileGate() {
  const { list, load, choose, offline } = useProfiles();
  const navigate = useNavigate();
  const { limits } = useEntitlements();
  const logout = useAuthStore((s) => s.logout);
  const reset = useProfiles((s) => s.reset);
  const [manage, setManage] = useState(false);
  const [entering, setEntering] = useState<Profile | null>(null);
  useEffect(() => { if (!entering) return; const timer = window.setTimeout(() => choose(entering), 1300); return () => window.clearTimeout(timer); }, [entering, choose]);
  const [edit, setEdit] = useState<Profile | "new" | null>(null);
  useEffect(() => { void load(); }, [load]);
  if (entering) return <div className="fixed inset-0 z-[80] bg-background grid place-items-center px-6 overflow-hidden"><Backdrop /><motion.div initial={{ opacity: 0, scale: .88, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: .4 }} className="relative text-center" role="status"><ProfileAvatar id={entering.avatar} size={170} className="mx-auto ring-4 ring-primary" /><p className="mt-8 font-display font-black text-[32px] leading-tight">Bienvenue, {entering.name}</p><p className="mt-3 text-muted-foreground">Ton univers t’attend.</p><div className="mx-auto mt-6 h-1 w-20 rounded-full bg-primary magi-entry-progress" /></motion.div></div>;
  if (edit) return <ProfileEditor profile={edit === "new" ? null : edit} onClose={() => setEdit(null)} />;
  return (
    <div className="fixed inset-0 z-[80] bg-background flex flex-col px-6 overflow-y-auto" style={{ paddingTop: "calc(env(safe-area-inset-top,0px) + 56px)", paddingBottom: "calc(env(safe-area-inset-bottom,0px) + 24px)" }}>
      <Backdrop />
      <h1 className="relative font-display font-black text-[38px] leading-none tracking-[-1.2px]">{manage ? "On change quoi ?" : "Qui regarde ?"}</h1>
      <div className="relative flex-1 grid content-center">
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 py-8">
          {list.map((p, i) => (
            <motion.button key={p.id} initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.07, type: "spring", stiffness: 300, damping: 20 }} onClick={() => (manage && p.id ? setEdit(p) : setEntering(p))} className="flex flex-col items-center gap-3 active:scale-95 transition-transform">
              <span className="relative">
                <ProfileAvatar id={p.avatar} size={122} className="ring-[3px] ring-foreground/90" />
                {manage && <span className="absolute inset-0 rounded-full bg-background/55 grid place-items-center"><Pencil className="w-8 h-8" /></span>}
              </span>
              <span className="font-bold text-[16px] max-w-full truncate">{p.name}</span>
            </motion.button>
          ))}
          <button onClick={() => {
            if (limits.profiles === 1 || list.length >= limits.profiles) { const first = list[0]; if (first) choose(first); navigate("/plans"); }
            else if (!offline) setEdit("new");
            else { const first = list[0]; if (first) choose(first); navigate("/plans"); }
          }} className="flex flex-col items-center gap-3 active:scale-95 transition-transform" aria-label="Ajouter un profil : Premium">
            <span className="relative w-[122px] h-[122px] rounded-full border-[3px] border-dashed border-foreground/60 grid place-items-center"><Plus className="w-10 h-10" /><span className="absolute bottom-0 right-0 w-10 h-10 rounded-full bg-primary text-primary-foreground grid place-items-center"><Crown className="w-5 h-5" /></span></span>
            <span className="font-bold text-[16px]">Ajouter un profil</span><span className="text-xs text-primary font-bold">Pro & Mage</span>
          </button>
        </div>
        {offline && <p className="flex items-center justify-center gap-2 text-sm text-foreground/80 text-center"><WifiOff className="w-4 h-4 shrink-0 text-primary" /> Pas de réseau : tes téléchargements t'attendent.</p>}
      </div>
      <button onClick={() => setManage((v) => !v)} disabled={offline} className="relative h-13 min-h-13 rounded-2xl border border-foreground/40 font-extrabold disabled:opacity-40">{manage ? "Terminé" : "Gérer les profils"}</button>
      <button onClick={() => { logout(); reset(); }} className="relative mt-1 h-12 font-bold text-foreground/80">Se déconnecter</button>
    </div>
  );
}
