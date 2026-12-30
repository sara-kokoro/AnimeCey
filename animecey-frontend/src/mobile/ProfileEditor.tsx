import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, Loader2, Shuffle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { getEntitlements } from "@/lib/entitlements";
import { announceLimit } from "@/lib/limits";
import { getApiError } from "@/api/axios";
import { AVATAR_GROUPS, ProfileAvatar, isAvatar, randomAvatar } from "./art/avatars";
import { useProfiles, type Profile } from "./lib/profiles";

export function ProfileEditor({ profile, onClose }: { profile: Profile | null; onClose: () => void }) {
  const { create, update, remove, list } = useProfiles();
  const [name, setName] = useState(profile?.name ?? "");
  const [avatar, setAvatar] = useState(() => (isAvatar(profile?.avatar) ? profile.avatar : randomAvatar()));
  const [tab, setTab] = useState(() => AVATAR_GROUPS.find((g) => avatar.startsWith(g.id))?.id ?? "anime");
  const pics = AVATAR_GROUPS.find((g) => g.id === tab)?.pics ?? [];
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const run = async (f: () => Promise<unknown>, ok: string) => {
    if (!profile && list.length >= getEntitlements().limits.profiles) { announceLimit("profiles"); return; }
    setBusy(true);
    try {
      await f();
      toast.success(ok);
      onClose();
    } catch (e) {
      toast.error(getApiError(e, "Pas de réseau. Réessaie dans un instant."));
      setBusy(false);
    }
  };
  const clean = name.trim();
  return (
    <div className="fixed inset-0 z-[85] bg-background overflow-y-auto">
      <div className="sticky top-0 z-10 bg-background/90 backdrop-blur-xl flex items-center gap-3 px-4 pb-3" style={{ paddingTop: "calc(env(safe-area-inset-top,0px) + 14px)" }}>
        <button onClick={onClose} aria-label="Retour" className="w-11 h-11 rounded-full border border-border grid place-items-center"><ChevronLeft /></button>
        <h1 className="flex-1 font-display font-black text-xl">{profile ? "Ton profil" : "Nouveau profil"}</h1>
        <button disabled={!clean || busy} onClick={() => run(() => (profile ? update({ ...profile, name: clean, avatar }) : create(clean, avatar)), profile ? "C'est noté." : `Bienvenue, ${clean} !`)} className="h-11 px-5 rounded-full bg-primary text-primary-foreground font-extrabold disabled:opacity-40">
          {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : "Enregistrer"}
        </button>
      </div>
      <div className="px-5 pb-16">
        <div className="flex flex-col items-center pt-6">
          <motion.div key={avatar} initial={{ scale: 0.7, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 380, damping: 16 }}><ProfileAvatar id={avatar} size={148} className="ring-4 ring-primary" /></motion.div>
          <button onClick={() => { const k = randomAvatar(); setAvatar(k); setTab(k.split("-")[0]); }} className="mt-4 h-11 px-5 rounded-full border border-border font-bold text-[14.5px] flex items-center gap-2 active:scale-95 transition-transform"><Shuffle className="w-4 h-4 text-primary" />Au hasard</button>
        </div>
        <label htmlFor="pname" className="block mt-8 text-sm font-bold text-foreground/80">Nom du profil</label>
        <input id="pname" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Comment on t'appelle ?" className="mt-1 w-full bg-transparent border-b-2 border-border focus:border-primary outline-none py-3 font-display font-extrabold text-2xl placeholder:text-muted-foreground/60" />
        <h2 className="mt-9 font-display font-black text-[24px] tracking-[-.6px]">Choisis ta photo</h2>
        <div role="tablist" aria-label="Univers des photos" className="mt-4 grid grid-cols-3 p-1 rounded-full bg-surface-2">
          {AVATAR_GROUPS.map((g) => (
            <button key={g.id} role="tab" aria-selected={tab === g.id} onClick={() => setTab(g.id)} className={`relative h-11 rounded-full font-extrabold text-[14.5px] transition-colors ${tab === g.id ? "text-primary-foreground" : "text-foreground/75"}`}>
              {tab === g.id && <motion.span layoutId="avatar-tab" transition={{ type: "spring", stiffness: 420, damping: 34 }} className="absolute inset-0 rounded-full bg-primary" />}<span className="relative">{g.title}</span>
            </button>
          ))}
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={tab} role="radiogroup" aria-label="Photos" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="mt-6 grid grid-cols-4 gap-x-3 gap-y-4 justify-items-center">
            {pics.map((p, i) => <button key={p.key} role="radio" aria-checked={avatar === p.key} aria-label={`Photo ${i + 1}`} onClick={() => setAvatar(p.key)} className={`rounded-full transition-all duration-200 active:scale-90 ${avatar === p.key ? "ring-4 ring-primary scale-105" : ""}`}><ProfileAvatar id={p.key} size={74} className="block" /></button>)}
          </motion.div>
        </AnimatePresence>
        {profile && list.length > 1 && (
          <button disabled={busy} onClick={() => (sure ? run(() => remove(profile.id), "Profil supprimé.") : setSure(true))} className="mt-10 w-full h-13 rounded-2xl border border-destructive/50 text-destructive font-extrabold flex items-center justify-center gap-2"><Trash2 className="w-5 h-5" />{sure ? "Oui, supprimer pour de bon" : "Supprimer ce profil"}</button>
        )}
      </div>
    </div>
  );
}
