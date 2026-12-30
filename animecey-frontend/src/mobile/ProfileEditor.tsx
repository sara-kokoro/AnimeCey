import { useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { getEntitlements } from "@/lib/entitlements";
import { useNavigate } from "@/lib/router";
import { getApiError } from "@/api/axios";
import { AVATAR_GROUPS, ProfileAvatar } from "./art/avatars";
import { useProfiles, type Profile } from "./lib/profiles";

export function ProfileEditor({ profile, onClose }: { profile: Profile | null; onClose: () => void }) {
  const navigate = useNavigate();
  const { create, update, remove, list } = useProfiles();
  const [name, setName] = useState(profile?.name ?? "");
  const [avatar, setAvatar] = useState(profile?.avatar ?? "fantome");
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const run = async (f: () => Promise<unknown>, ok: string) => {
    if (!profile && (getEntitlements().plan === "free" || list.length >= getEntitlements().limits.profiles)) { navigate("/plans"); return; }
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
        </div>
        <label htmlFor="pname" className="block mt-8 text-sm font-bold text-foreground/80">Nom du profil</label>
        <input id="pname" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Comment on t'appelle ?" className="mt-1 w-full bg-transparent border-b-2 border-border focus:border-primary outline-none py-3 font-display font-extrabold text-2xl placeholder:text-muted-foreground/60" />
        {AVATAR_GROUPS.map((g) => (
          <section key={g.title} className="mt-9">
            <h2 className="font-display font-black text-xl">{g.title}</h2>
            <p className="text-sm text-muted-foreground mt-0.5">{g.hint}</p>
            <div className="mt-4 -mx-5 px-5 flex gap-3 overflow-x-auto no-scrollbar py-1.5">
              {g.keys.map((k) => (
                <button key={k} onClick={() => setAvatar(k)} aria-pressed={avatar === k} aria-label={k} className={`shrink-0 rounded-full transition-transform active:scale-90 ${avatar === k ? "ring-4 ring-primary" : ""}`}><ProfileAvatar id={k} size={92} className="block" /></button>
              ))}
            </div>
          </section>
        ))}
        {profile && list.length > 1 && (
          <button disabled={busy} onClick={() => (sure ? run(() => remove(profile.id), "Profil supprimé.") : setSure(true))} className="mt-10 w-full h-13 rounded-2xl border border-destructive/50 text-destructive font-extrabold flex items-center justify-center gap-2"><Trash2 className="w-5 h-5" />{sure ? "Oui, supprimer pour de bon" : "Supprimer ce profil"}</button>
        )}
      </div>
    </div>
  );
}
