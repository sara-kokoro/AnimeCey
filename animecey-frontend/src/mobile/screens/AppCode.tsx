/** « J'ai un code » : un seul champ. On vérifie, puis les félicitations s'ouvrent. */
import { useRef, useState } from "react";
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import { ClipboardPaste } from "lucide-react";
import api, { getApiError } from "@/api/axios";
import { planOf } from "@/lib/entitlements";
import { useAuthStore, type AuthUser } from "@/stores/auth";
import { Navbar } from "../AppBar";
import { celebrate } from "../Celebration";
import { cta } from "../ui";

export default function AppCode() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const shake = useAnimationControls();
  const clean = code.replace(/\s+/g, "").toUpperCase();
  const canPaste = typeof navigator.clipboard?.readText === "function";

  const redeem = async () => {
    if (clean.length < 6 || busy) return;
    input.current?.blur();
    setBusy(true);
    setError("");
    try {
      // La recherche reste visible un instant, même quand le serveur répond aussitôt.
      const [{ data }] = await Promise.all([api.post<AuthUser | { user: AuthUser }>("/plans/redeem", { code: clean }), new Promise((r) => setTimeout(r, 1100))]);
      const fresh = ("user" in data ? data.user : data) as AuthUser;
      const cur = useAuthStore.getState().user;
      const user = cur ? { ...cur, ...fresh } : fresh;
      if (cur) useAuthStore.getState().setUser(user);
      const p = planOf(user);
      celebrate(p.id, p.until);
    } catch (e) {
      const res = (e as { response?: { status?: number } }).response;
      setError(!res ? "Pas de réseau. Réessaie dans un instant." : res.status === 404 ? "Ce code n'existe pas. Vérifie chaque caractère." : getApiError(e, "Ce code ne marche pas."));
      void shake.start({ x: [0, -14, 12, -8, 6, 0], transition: { duration: 0.42 } });
    } finally { setBusy(false); }
  };

  return (
    <div className="min-h-dvh bg-background flex flex-col overflow-hidden">
      <Navbar />
      <main className="relative flex-1 flex flex-col justify-center px-6 py-24">
        <motion.span aria-hidden="true" className="absolute left-1/2 top-1/2 w-[130vw] h-[130vw] -ml-[65vw] -mt-[78vw] rounded-full" style={{ background: "radial-gradient(circle, color-mix(in srgb, var(--primary) 24%, transparent), transparent 62%)" }} animate={{ scale: busy ? [1, 1.22, 1] : 1, opacity: clean.length ? 1 : 0.55 }} transition={busy ? { duration: 1.2, repeat: Infinity } : { duration: 0.5 }} />
        <motion.h1 initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="relative text-center font-display font-black text-[42px] leading-none tracking-[-1.6px]">Ton code</motion.h1>
        <motion.div animate={shake} className="relative mt-9">
          <motion.div initial={{ y: 40, opacity: 0, scale: 0.94 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 22, delay: 0.06 }} className={`relative h-[84px] rounded-[28px] bg-surface border-2 overflow-hidden flex items-center transition-colors duration-300 ${error ? "border-destructive" : clean.length >= 6 ? "border-primary" : "border-border focus-within:border-primary"}`}>
            <input ref={input} aria-label="Ton code" aria-invalid={!!error} aria-describedby={error ? "code-error" : undefined} value={code} disabled={busy} autoFocus onChange={(e) => { setCode(e.target.value); setError(""); }} onKeyDown={(e) => { if (e.key === "Enter") void redeem(); }} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" maxLength={48} placeholder="Tape ou colle-le"
              className="min-w-0 flex-1 h-full bg-transparent outline-hidden text-center px-5 font-display font-black uppercase tracking-[3px] placeholder:normal-case placeholder:tracking-normal placeholder:font-semibold placeholder:text-[19px] placeholder:text-muted-foreground" style={{ fontSize: clean.length > 14 ? 18 : 26 }} />
            {canPaste && !code && <button aria-label="Coller le code" onClick={() => void navigator.clipboard.readText().then((t) => setCode(t.trim().slice(0, 48)), () => input.current?.focus())} className="shrink-0 w-14 h-14 mr-3 rounded-[20px] bg-surface-2 text-primary grid place-items-center"><ClipboardPaste className="w-6 h-6" /></button>}
            {busy && <motion.span aria-hidden="true" className="absolute inset-y-0 w-28 bg-linear-to-r from-transparent via-primary/60 to-transparent" initial={{ left: "-30%" }} animate={{ left: "110%" }} transition={{ duration: 0.95, repeat: Infinity, ease: "easeInOut" }} />}
          </motion.div>
        </motion.div>
        <div className="relative min-h-14 py-3 grid place-items-center">
          <AnimatePresence mode="wait">{(error || busy) && <motion.p key={error || "busy"} id="code-error" role={error ? "alert" : "status"} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`text-center text-[15px] font-bold ${error ? "text-destructive" : "text-foreground/85"}`}>{error || "On cherche ton code…"}</motion.p>}</AnimatePresence>
        </div>
        <button onClick={() => void redeem()} disabled={clean.length < 6 || busy} className={`${cta} relative`}>Activer</button>
      </main>
    </div>
  );
}
