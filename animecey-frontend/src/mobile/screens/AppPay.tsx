/** Paiement d'un plan : le pays décide de la méthode. Afrique : Mobile Money. Ailleurs : PayPal uniquement. */
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, KeyRound, Loader2, Lock, Search, Send } from "lucide-react";
import api, { getApiError } from "@/api/axios";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { flag } from "@/components/donate/flags";
import { PAYMENT } from "@/config/payment";
import { SOCIAL } from "@/config/social";
import { useNavigate } from "@/lib/router";
import { Navbar } from "../AppBar";
import { COUNTRIES, ZONES, countryOf, currencyFor, methodFor, type Country, type PayMethod } from "../lib/countries";
import { PERIODS, PLAN_CARDS, isPaidPlan, openExternal, priceLabel, worldPrice } from "../lib/plans";
import { useQueryText } from "../lib/query";
import { refreshPlan } from "../lib/session";
import { cta } from "../ui";

const KEY = "magi:pay-country";
const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const spring = { type: "spring", stiffness: 210, damping: 25 } as const;

function CountrySheet({ open, value, onPick, onClose }: { open: boolean; value?: string; onPick: (c: Country) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  useEffect(() => { if (open) setQ(""); }, [open]);
  const list = useMemo(() => { const n = norm(q.trim()); return n ? COUNTRIES.filter((c) => norm(c.name).includes(n) || c.dial?.includes(n)) : COUNTRIES; }, [q]);
  return (
    <Drawer open={open} onOpenChange={(o) => !o && onClose()} shouldScaleBackground={false}>
      <DrawerContent className="z-[70] bg-surface rounded-t-[32px] h-[86dvh]">
        <div className="px-5 pt-4">
          <DrawerTitle className="font-display font-black text-[26px] tracking-[-.6px]">Ton pays</DrawerTitle>
          <DrawerDescription className="mt-1 text-[14px]">Il détermine ta méthode de paiement.</DrawerDescription>
          <label className="mt-4 h-13 flex items-center gap-3 rounded-2xl bg-background border border-border px-4 focus-within:border-primary"><Search className="w-5 h-5 text-primary shrink-0" /><input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher un pays" placeholder="Rechercher un pays" className="w-full h-full bg-transparent outline-hidden text-[16px]" /></label>
        </div>
        <div className="mt-2 flex-1 min-h-0 overflow-y-auto px-3 pb-8">
          {ZONES.map((z) => {
            const items = list.filter((c) => c.zone === z.id);
            return !!items.length && (
              <section key={z.id}>
                <h3 className="sticky top-0 bg-surface px-3 pt-4 pb-2 text-[14px] font-extrabold text-muted-foreground">{z.label}</h3>
                {items.map((c) => (
                  <button key={c.code} onClick={() => { onPick(c); onClose(); }} className={`w-full h-14 px-3 rounded-2xl flex items-center gap-4 text-left ${c.code === value ? "bg-primary/15" : ""}`}>
                    <span className="text-[26px] leading-none">{flag(c.code)}</span><span className="flex-1 min-w-0 truncate font-bold text-[16px]">{c.name}</span>{c.dial && <span className="text-[14px] text-muted-foreground tabular-nums">{c.dial}</span>}{c.code === value && <Check className="w-5 h-5 text-primary" />}
                  </button>
                ))}
              </section>
            );
          })}
          {!list.length && <p className="py-10 text-center font-bold">Aucun pays trouvé.</p>}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

const PhoneArt = () => (
  <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="16" y="5" width="32" height="54" rx="8" fill="var(--primary)" fillOpacity=".18" /><path d="M28 12h8" />
    <circle cx="32" cy="33" r="9" stroke="var(--primary)" /><path d="M28.5 33l2.7 2.7 4.6-5" stroke="var(--primary)" /><path d="M7 25c-2 5-2 10 0 15M57 25c2 5 2 10 0 15" opacity=".5" />
  </svg>
);
const PaypalArt = () => (
  <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0" aria-hidden="true"><rect width="64" height="64" rx="18" fill="#fff" /><path d="M26 12h14c8 0 12 5 10 12-2 8-8 11-15 11h-5l-3 14h-9z" fill="#003087" /><path d="M48 21c3 3 3 7 2 10-2 7-7 10-14 10h-4l-2.5 12H21l1-5h5l3-13h5c7 0 12-4 13-14z" fill="#0070e0" /></svg>
);

type Stage = "form" | "waiting" | "manual";
type Catalog = { countries: Record<string, { saspay: string[]; mf: string[] }>; crypto: string[] };
type Checkout = { reference: string; status: string; pay_url?: string; instructions?: string; bank_transfer?: Record<string, unknown>; details?: { receiver_email?: string; instructions?: string }; contact?: { whatsapp: string; telegram: string; email: string } };

export default function AppPay() {
  const nav = useNavigate();
  // Lu une seule fois : en quittant la page, l'adresse change avant que l'écran disparaisse.
  const text = useQueryText();
  const [{ plan, asked }] = useState(() => ({ plan: text("plan"), asked: Number(text("months")) }));
  const months = PERIODS.find((p) => p.months === asked)?.months ?? 1;
  const [country, setCountry] = useState<Country | undefined>(() => { try { return countryOf(localStorage.getItem(KEY) ?? ""); } catch { return undefined; } });
  const [sheet, setSheet] = useState(false);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [stage, setStage] = useState<Stage>("form");
  const [link, setLink] = useState("");
  const [receipt, setReceipt] = useState(false);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [methodChoice, setMethodChoice] = useState<PayMethod | null>(null);
  const [operator, setOperator] = useState("");
  const [cryptoAsset, setCryptoAsset] = useState("BTC");
  const [order, setOrder] = useState<Checkout | null>(null);
  useEffect(() => { api.get<Catalog>("/plans/catalog").then(({ data }) => setCatalog(data)).catch((e) => setError(getApiError(e, "Impossible de charger les moyens de paiement."))); }, []);

  useEffect(() => { if (!isPaidPlan(plan)) nav("/plans", { replace: true }); }, [plan, nav]);
  useEffect(() => {
    if (stage !== "waiting" || !order?.reference) return;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const { data } = await api.get<{status: string}>(`/plans/orders/${encodeURIComponent(order.reference)}`);
        if (data.status === "paid") { await refreshPlan(); nav("/profile", { replace: true }); }
        else if (data.status === "failed") { setStage("form"); setError("Le paiement n'a pas été confirmé. Choisis un autre moyen ou réessaie."); }
      } catch { /* connexion temporairement indisponible : on conserve la référence */ }
    };
    void check();
    const t = window.setInterval(() => void check(), 5000);
    return () => window.clearInterval(t);
  }, [stage, order?.reference, nav]);
  if (!isPaidPlan(plan)) return null;

  const card = PLAN_CARDS.find((c) => c.id === plan)!;
  const networks = country && catalog ? [...new Set([...(catalog.countries[country.code]?.saspay ?? []), ...(catalog.countries[country.code]?.mf ?? [])])] : [];
  const method: PayMethod | null = country ? (methodChoice ?? (networks.length ? "mobile_money" : "paypal")) : null;
  const currency = country ? currencyFor(country) : "XOF";
  const price = priceLabel(plan, months, currency);
  const digits = phone.replace(/\D/g, "");
  const ready = !!country && !!catalog && (method === "paypal" || method === "crypto" || (!!operator && digits.length >= 7 && digits.length <= 12));

  const pick = (c: Country) => { setCountry(c); setMethodChoice(null); setOperator(""); setOrder(null); setError(""); try { localStorage.setItem(KEY, c.code); } catch { /* sans effet */ } };
  const open = (url: string, manualReceipt = false) => { setLink(url); setReceipt(manualReceipt); setStage("waiting"); openExternal(url); };

  const pay = async () => {
    if (!ready || busy || !country || !method) return;
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post<Checkout>("/plans/checkout", { plan, months, method, country: country.code, currency, ...(method === "mobile_money" ? { operator, phone: `${country.dial}${digits}` } : {}), ...(method === "crypto" ? { crypto: cryptoAsset } : {}) });
      setOrder(data);
      if (method === "mobile_money") {
        setReceipt(false); setLink(data.pay_url ?? ""); setStage("waiting");
        if (data.pay_url) openExternal(data.pay_url);
      } else {
        setReceipt(true); setStage("manual");
      }
    } catch (e) {
      setError(getApiError(e, "Le paiement n'a pas pu démarrer. Vérifie ta connexion et réessaie."));
    } finally { setBusy(false); }
  };

  const telegram = SOCIAL.telegram && <button onClick={() => openExternal(SOCIAL.telegram)} className={cta}><Send className="w-5 h-5" />Écrire à l'équipe</button>;

  return (
    <div className="min-h-screen bg-background overflow-hidden">
      <Navbar />
      <main className="relative px-5" style={{ paddingTop: "calc(env(safe-area-inset-top,0px) + 82px)", paddingBottom: "calc(env(safe-area-inset-bottom,0px) + 40px)" }}>
        {/* Le plan choisi, comme un billet */}
        <motion.section initial={{ y: 50, opacity: 0, rotateX: 18 }} animate={{ y: 0, opacity: 1, rotateX: 0 }} transition={spring} className="magi-ticket relative rounded-[28px] bg-primary text-primary-foreground p-6 overflow-hidden">
          <svg viewBox="0 0 32 32" className="absolute -right-6 -top-4 w-40 h-40 opacity-15" fill="currentColor" aria-hidden="true"><path d="M4 10l6.5 5L16 5l5.5 10L28 10l-2.5 14h-19z" /></svg>
          <p className="relative font-bold text-[15px]">MagiStream {card.name}</p>
          <AnimatePresence mode="popLayout" initial={false}><motion.p key={price} initial={{ y: 26, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -26, opacity: 0 }} transition={spring} className="relative mt-1 font-display font-black text-[52px] leading-none tracking-[-2.4px]">{price}</motion.p></AnimatePresence>
          <div className="relative mt-6 pt-4 border-t-2 border-dashed border-primary-foreground/30 flex justify-between items-center font-bold text-[14.5px]"><span>{months === 1 ? "1 mois" : months === 3 ? "3 mois" : "1 an"}</span><button onClick={() => nav(`/plans?months=${months}`)} className="min-h-11 -my-3 px-2 -mr-2 underline underline-offset-4">Changer</button></div>
        </motion.section>

        <AnimatePresence mode="wait" initial={false}>
          {stage === "form" && (
            <motion.div key="form" initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.25 }}>
              <h1 className="mt-9 font-display font-black text-[30px] leading-tight tracking-[-1px]">{country ? "On y est presque." : "Tu paies depuis où ?"}</h1>
              <button onClick={() => setSheet(true)} className={`mt-5 w-full h-[68px] rounded-[22px] bg-surface border px-5 flex items-center gap-4 text-left active:scale-[.98] transition-transform ${country ? "border-border" : "border-primary"}`}>
                <span className="text-[30px] leading-none">{country ? flag(country.code) : "🌍"}</span><span className="flex-1 min-w-0 truncate font-extrabold text-[17px]">{country?.name ?? "Choisir mon pays"}</span><ChevronDown className="w-5 h-5 text-primary" />
              </button>
              {country && catalog && <div className="mt-4 grid grid-cols-3 gap-2" aria-label="Moyen de paiement">{([...(networks.length ? ["mobile_money"] : []), "paypal", "crypto"] as PayMethod[]).map((m) => <button key={m} onClick={() => { setMethodChoice(m); setError(""); }} aria-pressed={method === m} className={`min-h-12 rounded-2xl border text-sm font-bold ${method === m ? "border-primary bg-primary/15" : "border-border"}`}>{m === "mobile_money" ? "Mobile Money" : m === "paypal" ? "PayPal" : "Crypto"}</button>)}</div>}
              {method === "crypto" && <label className="mt-4 block font-bold">Actif<select className="mt-2 w-full h-14 rounded-2xl bg-surface px-4" value={cryptoAsset} onChange={(e) => setCryptoAsset(e.target.value)}>{catalog?.crypto.map((c) => <option key={c}>{c}</option>)}</select></label>}
              <AnimatePresence mode="popLayout" initial={false}>
                {method && country && (
                  <motion.section key={method} layout initial={{ opacity: 0, y: 40, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={spring} className="mt-4 rounded-[26px] bg-surface border border-border p-5">
                    <div className="flex items-center gap-4">
                      {method === "mobile_money" ? <PhoneArt /> : <PaypalArt />}
                      <div className="min-w-0"><h2 className="font-display font-black text-[21px] leading-tight">{method === "mobile_money" ? "Paiement via Mobile Money" : method === "crypto" ? "Cryptomonnaie · manuel" : "PayPal · manuel"}</h2><p className="mt-1 text-[14px] leading-snug text-muted-foreground">{method === "mobile_money" ? "Tu valides ensuite sur ton téléphone." : "Avec ton compte PayPal, dans ton navigateur."}</p></div>
                    </div>
                    {method === "mobile_money" && (
                      <div className="mt-5">
                        <label className="block mb-4 text-[14px] font-bold">Ton opérateur<select value={operator} onChange={(e) => setOperator(e.target.value)} className="mt-2 w-full h-14 rounded-2xl bg-background border border-border px-4"><option value="">Choisir un réseau</option>{networks.map((n) => <option key={n}>{n}</option>)}</select></label>
                        <label htmlFor="pay-phone" className="text-[14px] font-bold">Ton numéro Mobile Money</label>
                        <div className="mt-2 h-16 flex items-center rounded-[20px] bg-background border-2 border-border focus-within:border-primary transition-colors">
                          <span className="pl-5 pr-3 font-display font-black text-[19px] text-primary tabular-nums">{country.dial}</span>
                          <input id="pay-phone" type="tel" inputMode="tel" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d ]/g, "").slice(0, 16))} onKeyDown={(e) => { if (e.key === "Enter") void pay(); }} placeholder="Numéro" className="min-w-0 flex-1 h-full bg-transparent outline-hidden font-display font-extrabold text-[20px] tracking-[1px] placeholder:font-medium placeholder:tracking-normal placeholder:text-muted-foreground" />
                        </div>
                      </div>
                    )}
                  </motion.section>
                )}
              </AnimatePresence>
              {error && <p role="alert" className="mt-4 text-[15px] font-semibold text-destructive">{error}</p>}
              <button disabled={!ready || busy} onClick={() => void pay()} className={`${cta} mt-6`}>{busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Lock className="w-5 h-5" />}Payer {price}</button>
              <button onClick={() => nav("/code")} className="mt-2 w-full h-12 font-bold flex items-center justify-center gap-2"><KeyRound className="w-[18px] h-[18px]" />J'ai déjà un code</button>
            </motion.div>
          )}
          {stage === "waiting" && (
            <motion.div key="waiting" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="pt-10 text-center">
              <div className="relative mx-auto w-32 h-32 grid place-items-center" aria-hidden="true">{[0, 1, 2].map((i) => <motion.span key={i} className="absolute inset-0 rounded-full border-2 border-primary" initial={{ scale: 0.4, opacity: 0.9 }} animate={{ scale: 1.15, opacity: 0 }} transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.8, ease: "easeOut" }} />)}{method === "paypal" ? <PaypalArt /> : <PhoneArt />}</div>
              <h1 className="mt-6 font-display font-black text-[30px] leading-tight tracking-[-1px]" role="status">{receipt ? "Paie, puis récupère ton code." : "On attend ton paiement."}</h1>
              <p className="mt-3 text-[16px] leading-relaxed text-foreground/80">{receipt ? "Envoie ton reçu PayPal à l'équipe : elle te donne le code qui active ton plan." : "Dès qu'il est confirmé, ton plan s'active ici tout seul."}</p>
              {order?.reference && <p className="mt-3 text-sm font-bold">Référence : {order.reference}</p>}
              {order?.bank_transfer && <div className="mt-4 rounded-2xl bg-surface p-4 text-left"><p className="font-bold">Virement bancaire · compte dédié à cette commande</p>{Object.entries(order.bank_transfer).map(([key,value]) => <p key={key} className="mt-2 text-sm break-all">{key} : {String(value)}</p>)}</div>}
              <div className="mt-7 space-y-2">{receipt && telegram}{link && <button onClick={() => openExternal(link)} className={receipt ? "w-full h-13 rounded-2xl border border-foreground/30 font-extrabold" : cta}>Rouvrir la page de paiement</button>}{receipt && <button onClick={() => nav("/code")} className="w-full h-12 font-bold">J'ai mon code</button>}<button onClick={() => setStage("form")} className="w-full h-12 font-bold text-foreground/75">Modifier mes informations</button></div>
            </motion.div>
          )}
          {stage === "manual" && (
            <motion.div key="manual" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="pt-10">
              <h1 className="font-display font-black text-[30px] leading-tight">{method === "crypto" ? "Ton paiement crypto, avec l’équipe." : "Ton paiement PayPal, avec l’équipe."}</h1>
              <p className="mt-3 text-[16px] leading-relaxed">{order?.details?.instructions ?? "Contacte l’équipe avec ta référence avant d’envoyer les fonds. Après vérification, elle te transmet ton code."}</p>
              {order?.reference && <p className="mt-4 font-bold">Référence : {order.reference}</p>}
              {method === "paypal" && order?.details?.receiver_email && <p className="mt-3 break-all font-bold">Destinataire PayPal : {order.details.receiver_email}</p>}
              <div className="mt-7 space-y-2">{telegram}{order?.contact?.whatsapp && <button className={cta} onClick={() => openExternal(order.contact!.whatsapp)}>Contacter sur WhatsApp</button>}{order?.contact?.email && <a className={cta} href={`mailto:${order.contact.email}?subject=${encodeURIComponent("Paiement MagiStream " + order.reference)}`}>Contacter par email</a>}<button onClick={() => nav("/code")} className="w-full h-13 rounded-2xl border border-foreground/30 font-extrabold">J’ai mon code</button><button onClick={() => setStage("form")} className="w-full h-12 font-bold">Changer de moyen de paiement</button></div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
      <CountrySheet open={sheet} value={country?.code} onPick={pick} onClose={() => setSheet(false)} />
    </div>
  );
}
