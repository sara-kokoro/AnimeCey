/** Paiement des plans MagiStream : opérateurs du catalogue backend, PayPal et crypto. */
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, KeyRound, Loader2, Lock, Search, Send, Copy, ShieldCheck } from "lucide-react";
import api, { getApiError } from "@/api/axios";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { flag } from "@/components/donate/flags";
import { SOCIAL } from "@/config/social";
import { useNavigate } from "@/lib/router";
import { Navbar } from "../AppBar";
import { COUNTRIES, ZONES, countryOf, currencyFor, type Country } from "../lib/countries";
import { PERIODS, PLAN_CARDS, isPaidPlan, openExternal, priceLabel } from "../lib/plans";
import { useQueryText } from "../lib/query";
import { refreshPlan } from "../lib/session";
import { cta } from "../ui";

const KEY = "magi:pay-country";
const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const spring = { type: "spring", stiffness: 210, damping: 25 } as const;
type Method = "mobile_money" | "paypal" | "crypto";
type Catalog = { countries?: Record<string, { name?: string; saspay?: string[]; mf?: string[] }>; crypto?: string[] };
type CheckoutResult = { reference: string; status: string; pay_url?: string; details?: Record<string, unknown>; contact?: { whatsapp?: string; telegram?: string; email?: string } };
type OrderResult = { reference: string; status: string; plan?: string; months?: number; expires_at?: string | null };

function CountrySheet({ open, value, onPick, onClose }: { open: boolean; value?: string; onPick: (c: Country) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  useEffect(() => { if (open) setQ(""); }, [open]);
  const list = useMemo(() => { const n = norm(q.trim()); return n ? COUNTRIES.filter((c) => norm(c.name).includes(n) || c.dial?.includes(n)) : COUNTRIES; }, [q]);
  return (
    <Drawer open={open} onOpenChange={(o) => !o && onClose()} shouldScaleBackground={false}>
      <DrawerContent className="z-[70] bg-surface rounded-t-[32px] h-[86dvh]">
        <div className="px-5 pt-4">
          <DrawerTitle className="font-display font-black text-[26px] tracking-[-.6px]">Ton pays</DrawerTitle>
          <DrawerDescription className="mt-1 text-[14px]">Choisis ton pays pour afficher les opérateurs disponibles.</DrawerDescription>
          <label className="mt-4 h-13 flex items-center gap-3 rounded-2xl bg-background border border-border px-4 focus-within:border-primary"><Search className="w-5 h-5 text-primary shrink-0" /><input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher un pays" placeholder="Rechercher un pays" className="w-full h-full bg-transparent outline-hidden text-[16px]" /></label>
        </div>
        <div className="mt-2 flex-1 min-h-0 overflow-y-auto px-3 pb-8">
          {ZONES.map((z) => { const items = list.filter((c) => c.zone === z.id); return !!items.length && <section key={z.id}><h3 className="sticky top-0 bg-surface px-3 pt-4 pb-2 text-[14px] font-extrabold text-muted-foreground">{z.label}</h3>{items.map((c) => <button key={c.code} onClick={() => { onPick(c); onClose(); }} className={`w-full h-14 px-3 rounded-2xl flex items-center gap-4 text-left ${c.code === value ? "bg-primary/15" : ""}`}><span className="text-[26px] leading-none">{flag(c.code)}</span><span className="flex-1 min-w-0 truncate font-bold text-[16px]">{c.name}</span>{c.dial && <span className="text-[14px] text-muted-foreground tabular-nums">{c.dial}</span>}{c.code === value && <Check className="w-5 h-5 text-primary" />}</button>)}</section>; })}
          {!list.length && <p className="py-10 text-center font-bold">Aucun pays trouvé.</p>}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
const PhoneArt = () => <div className="w-14 h-14 rounded-2xl bg-primary/10 grid place-items-center text-primary text-3xl" aria-hidden="true">📱</div>;
const PaypalArt = () => <div className="w-14 h-14 rounded-2xl bg-white grid place-items-center text-[#003087] font-black text-3xl" aria-hidden="true">P</div>;
const CryptoArt = () => <div className="w-14 h-14 rounded-2xl bg-primary/10 grid place-items-center text-primary text-3xl" aria-hidden="true">₿</div>;

export default function AppPay() {
  const nav = useNavigate();
  const text = useQueryText();
  const [{ plan, asked }] = useState(() => ({ plan: text("plan"), asked: Number(text("months")) }));
  const months = PERIODS.find((p) => p.months === asked)?.months ?? 1;
  const [country, setCountry] = useState<Country | undefined>(() => { try { return countryOf(localStorage.getItem(KEY) ?? ""); } catch { return undefined; } });
  const [sheet, setSheet] = useState(false);
  const [catalog, setCatalog] = useState<Catalog>({});
  const [method, setMethod] = useState<Method>("mobile_money");
  const [operator, setOperator] = useState("");
  const [crypto, setCrypto] = useState("");
  const [phone, setPhone] = useState("");
  const [senderEmail, setSenderEmail] = useState("");
  const [transactionRef, setTransactionRef] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [stage, setStage] = useState<"form" | "manual" | "waiting" | "success">("form");
  const [order, setOrder] = useState<CheckoutResult | null>(null);
  const [status, setStatus] = useState("");
  const [manualSent, setManualSent] = useState(false);

  useEffect(() => { if (!isPaidPlan(plan)) nav("/plans", { replace: true }); }, [plan, nav]);
  useEffect(() => { void api.get<Catalog>("/plans/catalog").then(({ data }) => setCatalog(data)).catch(() => undefined); }, []);
  useEffect(() => {
    if (stage !== "waiting" || !order?.reference) return;
    const poll = async () => {
      try {
        const { data } = await api.get<OrderResult>(`/plans/orders/${encodeURIComponent(order.reference)}`);
        setStatus(data.status);
        if (data.status === "paid") { setStage("success"); await refreshPlan().catch(() => undefined); }
      } catch { /* le suivi pourra reprendre au prochain cycle */ }
    };
    void poll();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void poll(); }, 6000);
    return () => window.clearInterval(timer);
  }, [stage, order?.reference]);

  if (!isPaidPlan(plan)) return null;
  const card = PLAN_CARDS.find((c) => c.id === plan)!;
  const cfg = country ? catalog.countries?.[country.code] : undefined;
  const operators = [...(cfg?.saspay ?? []), ...(cfg?.mf ?? [])].filter((v, i, a) => a.indexOf(v) === i);
  const currency = country ? currencyFor(country) : "XOF";
  const price = priceLabel(plan, months, currency);
  const digits = phone.replace(/\D/g, "");
  const ready = !!country && (method !== "mobile_money" || (!!operator && digits.length >= 7 && digits.length <= 15)) && (method !== "crypto" || !!crypto);
  const pick = (c: Country) => { setCountry(c); setOperator(""); setPhone(""); setError(""); try { localStorage.setItem(KEY, c.code); } catch { /* stockage facultatif */ } };
  const contact = order?.contact ?? {};
  const supportUrl = contact.whatsapp || contact.telegram || SOCIAL.telegram || "";
  const detail = (key: string) => typeof order?.details?.[key] === "string" ? String(order.details[key]) : "";
  const copy = (value: string) => { if (value) void navigator.clipboard?.writeText(value); };

  const pay = async () => {
    if (!ready || busy || !country) return;
    setBusy(true); setError("");
    try {
      const { data } = await api.post<CheckoutResult>("/plans/checkout", {
        plan, months, method, country: country.code, currency,
        ...(method === "mobile_money" ? { operator, phone: `${country.dial ?? ""}${digits}` } : {}),
        ...(method === "crypto" ? { crypto } : {}),
      });
      setOrder(data);
      if (method === "mobile_money" && data.pay_url) { setStage("waiting"); openExternal(data.pay_url); }
      else if (method === "paypal" || method === "crypto") setStage("manual");
      else setError("Le prestataire n'a pas renvoyé de page de paiement. Essaie un autre opérateur.");
    } catch (e) { setError(getApiError(e, "Le paiement n'a pas pu démarrer. Vérifie les informations puis réessaie.")); }
    finally { setBusy(false); }
  };

  const sendProof = async () => {
    if (!order?.reference || busy) return;
    setBusy(true); setError("");
    try {
      await api.post("/plans/manual-proof", { reference: order.reference, sender_email: senderEmail || undefined, transaction_reference: transactionRef || undefined, note: note || undefined });
      setManualSent(true);
    } catch (e) { setError(getApiError(e, "Impossible de transmettre ces informations. Contacte le support avec ta référence de commande.")); }
    finally { setBusy(false); }
  };
  const telegram = supportUrl && <button onClick={() => openExternal(supportUrl)} className={`${cta} mt-2`}><Send className="w-5 h-5" />Contacter le support</button>;

  return (
    <div className="min-h-screen bg-background overflow-hidden">
      <Navbar />
      <main className="relative px-5" style={{ paddingTop: "calc(env(safe-area-inset-top,0px) + 82px)", paddingBottom: "calc(env(safe-area-inset-bottom,0px) + 40px)" }}>
        <motion.section initial={{ y: 50, opacity: 0, rotateX: 18 }} animate={{ y: 0, opacity: 1, rotateX: 0 }} transition={spring} className="magi-ticket relative rounded-[28px] bg-primary text-primary-foreground p-6 overflow-hidden">
          <p className="relative font-bold text-[15px]">MagiStream {card.name}</p>
          <p className="relative mt-1 font-display font-black text-[52px] leading-none tracking-[-2.4px]">{price}</p>
          <div className="relative mt-6 pt-4 border-t-2 border-dashed border-primary-foreground/30 flex justify-between items-center font-bold text-[14.5px]"><span>{months === 1 ? "1 mois" : months === 3 ? "3 mois" : "1 an"}</span><button onClick={() => nav(`/plans?months=${months}`)} className="min-h-11 -my-3 px-2 -mr-2 underline underline-offset-4">Changer</button></div>
        </motion.section>

        <AnimatePresence mode="wait" initial={false}>
          {stage === "form" && <motion.div key="form" initial={{ opacity: 0, x: -25 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="pt-8">
            <h1 className="font-display font-black text-[30px] leading-tight tracking-[-1px]">{country ? "Choisis ton paiement." : "Tu paies depuis où ?"}</h1>
            <button onClick={() => setSheet(true)} className={`mt-5 w-full h-[68px] rounded-[22px] bg-surface border px-5 flex items-center gap-4 text-left ${country ? "border-border" : "border-primary"}`}><span className="text-[30px]">{country ? flag(country.code) : "🌍"}</span><span className="flex-1 min-w-0 truncate font-extrabold text-[17px]">{country?.name ?? "Choisir mon pays"}</span><ChevronDown className="w-5 h-5 text-primary" /></button>
            {country && <div className="mt-5 grid grid-cols-3 gap-2">
              {([["mobile_money","Mobile Money"],["paypal","PayPal"],["crypto","Crypto"]] as [Method,string][]).map(([m,label]) => <button key={m} onClick={() => { setMethod(m); setError(""); }} className={`min-h-12 rounded-xl border text-[13px] font-extrabold ${method === m ? "border-primary bg-primary/10 text-primary" : "border-border bg-surface"}`}>{label}</button>)}
            </div>}
            {country && <motion.section key={method + country.code} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="mt-4 rounded-[26px] bg-surface border border-border p-5">
              <div className="flex items-center gap-4">{method === "mobile_money" ? <PhoneArt /> : method === "paypal" ? <PaypalArt /> : <CryptoArt />}<div><h2 className="font-display font-black text-[21px]">{method === "mobile_money" ? "Mobile Money" : method === "paypal" ? "Paiement PayPal" : "Paiement crypto"}</h2><p className="mt-1 text-[13px] text-muted-foreground">{method === "mobile_money" ? "Sélectionne ton opérateur." : method === "paypal" ? "Paiement manuel, confirmé par le support." : "Choisis la monnaie et le réseau avant de contacter le support."}</p></div></div>
              {method === "mobile_money" && <>
                <label className="block mt-5 text-[14px] font-bold">Opérateur</label>
                <select value={operator} onChange={(e) => setOperator(e.target.value)} className="mt-2 w-full h-14 rounded-xl border border-border bg-background px-4 font-bold"><option value="">Choisir un opérateur</option>{operators.map((op) => <option key={op} value={op}>{op}</option>)}</select>
                {!operators.length && <p className="mt-2 text-[13px] text-muted-foreground">Aucun opérateur mobile n'est configuré pour ce pays. Essaie PayPal ou crypto.</p>}
                <label htmlFor="pay-phone" className="block mt-4 text-[14px] font-bold">Numéro Mobile Money</label>
                <div className="mt-2 h-16 flex items-center rounded-[20px] bg-background border-2 border-border focus-within:border-primary"><span className="pl-4 pr-2 font-display font-black text-[17px] text-primary">{country.dial ?? ""}</span><input id="pay-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d ]/g, "").slice(0, 18))} placeholder="Numéro" className="min-w-0 flex-1 h-full bg-transparent outline-hidden font-display font-extrabold text-[20px]" /></div>
              </>}
              {method === "crypto" && <><label className="block mt-5 text-[14px] font-bold">Monnaie / réseau</label><select value={crypto} onChange={(e) => setCrypto(e.target.value)} className="mt-2 w-full h-14 rounded-xl border border-border bg-background px-4 font-bold"><option value="">Choisir une crypto</option>{(catalog.crypto ?? ["BTC","USDT (TON)","USDT (TRC20)","USDT (BEP20)","ETH","GRAM (TON)","BNB","SOLANA","TRON","LTC"]).map((c) => <option key={c} value={c}>{c}</option>)}</select><p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">Ne transfère rien avant d'avoir reçu l'adresse et le réseau exacts du support.</p></>}
              {method === "paypal" && <p className="mt-5 text-[14px] leading-relaxed text-muted-foreground">L'adresse PayPal de réception et les instructions seront affichées après la création de ta commande.</p>}
            </motion.section>}
            {error && <p role="alert" className="mt-4 text-[14px] font-semibold text-destructive">{error}</p>}
            <button disabled={!ready || busy} onClick={() => void pay()} className={`${cta} mt-6`}>{busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Lock className="w-5 h-5" />}Continuer — {price}</button>
            <button onClick={() => nav("/code")} className="mt-2 w-full h-12 font-bold flex items-center justify-center gap-2"><KeyRound className="w-[18px] h-[18px]" />J'ai déjà un code</button>
          </motion.div>}

          {stage === "manual" && <motion.div key="manual" initial={{ opacity: 0, x: 25 }} animate={{ opacity: 1, x: 0 }} className="pt-8">
            <div className="flex items-center gap-3"><ShieldCheck className="w-8 h-8 text-primary" /><h1 className="font-display font-black text-[27px]">Commande créée</h1></div>
            <p className="mt-2 text-sm text-muted-foreground">Référence : <strong className="text-foreground">{order?.reference}</strong></p>
            {method === "paypal" ? <section className="mt-5 rounded-2xl border border-border bg-surface p-5"><h2 className="font-extrabold">Paiement PayPal</h2><p className="mt-2 text-sm text-muted-foreground">Envoie exactement {order?.amount ?? price} {order?.currency ?? currency} à cette adresse :</p><div className="mt-3 flex gap-2 items-center"><code className="min-w-0 flex-1 break-all font-bold">{detail("receiver_email") || "Adresse communiquée par le support"}</code>{detail("receiver_email") && <button onClick={() => copy(detail("receiver_email"))} aria-label="Copier l'adresse"><Copy className="w-5 h-5" /></button>}</div><p className="mt-3 text-sm leading-relaxed">{detail("instructions")}</p></section> : <section className="mt-5 rounded-2xl border border-border bg-surface p-5"><h2 className="font-extrabold">Paiement crypto : {crypto}</h2><p className="mt-2 text-sm leading-relaxed">{detail("instructions") || "Contacte le support pour obtenir l'adresse et le réseau exacts."}</p></section>}
            {manualSent ? <div className="mt-5 rounded-2xl bg-primary/10 p-4 text-sm font-semibold text-primary">Tes informations ont été transmises. Le support vérifiera le paiement et te communiquera ton code d'activation.</div> : <>
              <h2 className="mt-6 font-extrabold">Après le paiement, transmets les informations</h2>
              <label className="block mt-3 text-sm font-bold">Email expéditeur (PayPal, si applicable)</label><input value={senderEmail} onChange={(e) => setSenderEmail(e.target.value)} type="email" placeholder="nom@exemple.com" className="mt-2 w-full h-12 rounded-xl bg-surface border border-border px-4" />
              <label className="block mt-3 text-sm font-bold">Référence de transaction</label><input value={transactionRef} onChange={(e) => setTransactionRef(e.target.value)} placeholder="ID de transaction" className="mt-2 w-full h-12 rounded-xl bg-surface border border-border px-4" />
              <label className="block mt-3 text-sm font-bold">Note (facultatif)</label><textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Précisions utiles..." className="mt-2 w-full rounded-xl bg-surface border border-border p-4" />
              {error && <p role="alert" className="mt-3 text-sm font-semibold text-destructive">{error}</p>}
              <button disabled={busy || (!senderEmail && !transactionRef && !note)} onClick={() => void sendProof()} className={`${cta} mt-4`}>{busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}Transmettre mes informations</button>
            </>}
            {telegram}
            <button onClick={() => nav("/code")} className="mt-3 w-full h-12 font-bold">J'ai reçu mon code d'activation</button>
          </motion.div>}

          {stage === "waiting" && <motion.div key="waiting" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="pt-12 text-center"><div className="mx-auto w-24 h-24 rounded-full bg-primary/10 grid place-items-center"><PhoneArt /></div><h1 className="mt-6 font-display font-black text-[29px]">Validation du paiement</h1><p className="mt-3 text-sm leading-relaxed text-muted-foreground">Valide la demande sur ton téléphone. Cette page vérifie automatiquement le statut de ta commande.</p><p className="mt-4 text-sm font-bold">Référence : {order?.reference}</p><p className="mt-2 text-xs text-muted-foreground">Statut : {status || "en attente"}</p>{order?.pay_url && <button onClick={() => openExternal(order.pay_url!)} className={`${cta} mt-6`}>Rouvrir le paiement</button>}</motion.div>}

          {stage === "success" && <motion.div key="success" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="pt-12 text-center"><div className="mx-auto w-20 h-20 rounded-full bg-primary/10 grid place-items-center"><Check className="w-10 h-10 text-primary" /></div><h1 className="mt-6 font-display font-black text-[30px]">Ton plan est activé !</h1><p className="mt-3 text-sm text-muted-foreground">Le paiement a été confirmé. Profite de MagiStream {card.name}.</p><button onClick={() => nav("/")} className={`${cta} mt-7`}>Continuer</button></motion.div>}
        </AnimatePresence>
      </main>
      <CountrySheet open={sheet} value={country?.code} onPick={pick} onClose={() => setSheet(false)} />
    </div>
  );
}
