import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BellPlus, Check, Loader2, Mail, MessageCircle, Plus, Send } from "lucide-react";
import { toast } from "sonner";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { getApiError } from "@/api/axios";
import { makeRequest, searchRequestable, type RequestableTitle } from "@/api/requests";
import { announceLimit } from "@/lib/limits";
import { forgetContact, loadContact, saveContact } from "@/lib/requestContacts";
import { useAuthStore } from "@/stores/auth";

type Step = "info" | "contact" | "done";
type Channel = "email" | "telegram";

function RequestCard({ item, onOpen }: { item: RequestableTitle; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      className="group text-left rounded-xl overflow-hidden bg-surface border border-border-subtle hover:border-primary transition-colors"
    >
      <div className="aspect-[2/3] bg-surface-2">
        {item.poster_url ? (
          <img src={item.poster_url} alt={item.title} loading="lazy" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-muted-foreground text-xs p-2 text-center">
            Pas d'affiche
          </div>
        )}
      </div>
      <div className="p-3">
        <p className="font-display font-semibold text-sm line-clamp-2 min-h-[2.5rem]">{item.title}</p>
        <p className="mt-2 inline-flex items-center gap-2 font-body font-extrabold text-primary text-sm">
          <BellPlus className="w-6 h-6 shrink-0" strokeWidth={3} />
          <Plus className="w-5 h-5 shrink-0 -ml-1" strokeWidth={3.5} />
          Faire la demande
        </p>
      </div>
    </button>
  );
}

function RequestDrawer({ item, onClose }: { item: RequestableTitle | null; onClose: () => void }) {
  const user = useAuthStore((s) => s.user);
  const [step, setStep] = useState<Step>("info");
  const [channel, setChannel] = useState<Channel>("email");
  const [email, setEmail] = useState("");
  const [telegram, setTelegram] = useState("");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);

  // À chaque nouveau titre : on repart de l'étape 1, coordonnées pré-remplies si elles sont encore mémorisées
  useEffect(() => {
    if (!item) return;
    const saved = loadContact();
    setStep("info");
    setChannel(saved?.channel ?? "email");
    setEmail(saved?.email ?? user?.email ?? "");
    setTelegram(saved?.telegram ?? "");
    setRemember(true);
  }, [item, user?.email]);

  async function submit() {
    if (!item || busy) return;
    if (channel === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s.]{2,}$/.test(email.trim())) {
      toast.error("Entre une adresse e-mail valide.");
      return;
    }
    if (channel === "telegram" && !/^@?[A-Za-z][A-Za-z0-9_]{4,31}$/.test(telegram.trim())) {
      toast.error("Entre ton pseudo Telegram (ex. @monpseudo).");
      return;
    }
    setBusy(true);
    try {
      const contact = channel === "email" ? email.trim() : telegram.trim().replace(/^@?/, "@");
      await makeRequest({ tmdb_id: item.tmdb_id, media_type: item.media_type, channel, contact });
      if (remember) {
        const old = loadContact();
        saveContact({
          channel,
          email: channel === "email" ? email.trim() : old?.email,
          telegram: channel === "telegram" ? contact : old?.telegram,
        });
      } else forgetContact();
      setStep("done");
    } catch (err) {
      if ((err as { response?: { status?: number } }).response?.status === 429 && announceLimit("requests")) return;
      toast.error(getApiError(err, "Impossible d'envoyer la demande pour le moment."));
    } finally {
      setBusy(false);
    }
  }

  const meta = item
    ? [item.year, item.media_type === "movie" ? "Film" : "Série", item.genres.join(", ")].filter(Boolean).join(" · ")
    : "";

  return (
    <Drawer open={!!item} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent className="max-h-[92vh]">
        {item && (
          <div className="overflow-y-auto px-4 pb-8 mx-auto w-full max-w-xl">
            <DrawerHeader className="px-0">
              <DrawerTitle className="sr-only">{item.title}</DrawerTitle>
              <DrawerDescription className="sr-only">Demander l'ajout de ce titre</DrawerDescription>
            </DrawerHeader>

            <div className="flex gap-4">
              <div className="w-28 shrink-0 aspect-[2/3] rounded-lg overflow-hidden bg-surface-2">
                {item.poster_url && <img src={item.poster_url} alt={item.title} className="w-full h-full object-cover" />}
              </div>
              <div className="min-w-0">
                <h2 className="font-display font-extrabold text-xl leading-tight">{item.title}</h2>
                <p className="mt-1 text-sm text-muted-foreground font-body">{meta}</p>
                {item.requests > 0 && (
                  <p className="mt-2 text-xs text-primary font-body font-semibold">
                    {item.requests} personne{item.requests > 1 ? "s" : ""} l'ont déjà demandé
                  </p>
                )}
              </div>
            </div>

            {step === "info" && (
              <>
                <p className="mt-4 text-sm font-body text-foreground/90 whitespace-pre-line">
                  {item.overview || "Pas de résumé disponible."}
                </p>
                <button
                  onClick={() => setStep("contact")}
                  className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground font-body font-extrabold py-3.5"
                >
                  <BellPlus className="w-6 h-6" strokeWidth={3} /> Faire la demande
                </button>
              </>
            )}

            {step === "contact" && (
              <div className="mt-6">
                <p className="font-display font-bold mb-3">Où veux-tu être prévenu quand ce sera disponible ?</p>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    disabled
                    className="rounded-xl border border-border-subtle bg-surface p-3 text-xs font-body opacity-50 flex flex-col items-center gap-1"
                  >
                    <MessageCircle className="w-6 h-6" strokeWidth={2.5} /> WhatsApp
                    <span className="text-[10px] text-muted-foreground">bientôt</span>
                  </button>
                  {(
                    [
                      ["telegram", "Télégram", Send],
                      ["email", "E-mail", Mail],
                    ] as const
                  ).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      onClick={() => setChannel(id)}
                      className={`rounded-xl border p-3 text-xs font-body font-semibold flex flex-col items-center gap-1 transition-colors ${
                        channel === id ? "border-primary bg-primary/10 text-primary" : "border-border-subtle bg-surface"
                      }`}
                    >
                      <Icon className="w-6 h-6" strokeWidth={2.5} /> {label}
                    </button>
                  ))}
                </div>

                {channel === "email" ? (
                  <input
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ton@email.com"
                    className="mt-4 w-full bg-surface border border-border-subtle rounded-xl px-4 py-3 font-body focus:outline-none focus:border-primary"
                  />
                ) : (
                  <>
                    <input
                      type="text"
                      autoCapitalize="none"
                      autoCorrect="off"
                      value={telegram}
                      onChange={(e) => setTelegram(e.target.value)}
                      placeholder="@tonpseudo"
                      className="mt-4 w-full bg-surface border border-border-subtle rounded-xl px-4 py-3 font-body focus:outline-none focus:border-primary"
                    />
                    <p className="mt-2 text-xs text-muted-foreground font-body">
                      Tu recevras un message Telegram avec l'affiche dès que le titre est disponible. Ton pseudo se trouve
                      dans Telegram → Paramètres.
                    </p>
                  </>
                )}

                <label className="mt-4 flex items-center gap-2 text-sm font-body cursor-pointer">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="w-4 h-4 accent-primary"
                  />
                  Retenir mes coordonnées pendant 7 jours
                </label>

                <button
                  onClick={submit}
                  disabled={busy}
                  className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground font-body font-extrabold py-3.5 disabled:opacity-60"
                >
                  {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" strokeWidth={3} />}
                  Envoyer la demande
                </button>
              </div>
            )}

            {step === "done" && (
              <div className="mt-6 text-center">
                <div className="mx-auto w-14 h-14 rounded-full bg-primary/15 text-primary flex items-center justify-center">
                  <Check className="w-8 h-8" strokeWidth={3.5} />
                </div>
                <p className="mt-3 font-display font-bold text-lg">Demande envoyée !</p>
                <p className="mt-1 text-sm text-muted-foreground font-body">
                  {channel === "telegram"
                    ? `On t'écrit sur Telegram (${telegram.trim().replace(/^@?/, "@")}) dès que « ${item.title} » est disponible.`
                    : `On te contacte à ${email.trim()} dès que « ${item.title} » est disponible.`}
                </p>
                <button onClick={onClose} className="mt-4 text-sm font-body text-muted-foreground underline">
                  Fermer
                </button>
              </div>
            )}
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}

/**
 * Suggestions TMDB à demander, sous les résultats de la recherche (page Recherche et Catalogue).
 * Sans résultat dans Magi-Stream : toutes les suggestions. Avec des résultats : 6 suggestions, pour le cas
 * « j'ai trouvé One Piece mais je voulais One Piece Gold ».
 */
export function RequestSection({ q, hasResults = false }: { q: string; hasResults?: boolean }) {
  const [selected, setSelected] = useState<RequestableTitle | null>(null);
  const [showAll, setShowAll] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["search-requestable", q],
    queryFn: () => searchRequestable(q),
    enabled: q.length >= 2,
    staleTime: 5 * 60_000,
  });

  useEffect(() => setShowAll(false), [q]);

  if (isLoading) {
    // Avec des résultats déjà affichés, on n'ajoute pas de bruit en attendant
    return hasResults ? null : (
      <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Recherche de suggestions...
      </span>
    );
  }
  if (!data?.length) return null;

  const limit = hasResults && !showAll ? 6 : data.length;
  const items = data.slice(0, limit);

  return (
    <section className={hasResults ? "mt-12 pt-8 border-t border-border-subtle" : ""}>
      <h2 className="font-display font-extrabold text-xl mb-1">
        {hasResults ? "Tu cherches autre chose ?" : "Pas encore sur Magi-Stream"}
      </h2>
      <p className="text-sm text-muted-foreground font-body mb-5">
        {hasResults
          ? "Ces titres ne sont pas encore disponibles. Fais la demande, on t'avertit dès qu'ils arrivent."
          : "Fais la demande : on t'avertit dès que le titre est disponible."}
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
        {items.map((it) => (
          <RequestCard key={`${it.media_type}-${it.tmdb_id}`} item={it} onOpen={() => setSelected(it)} />
        ))}
      </div>
      {limit < data.length && (
        <button
          onClick={() => setShowAll(true)}
          className="mt-5 mx-auto flex items-center justify-center rounded-full border border-border-subtle bg-surface px-5 py-2 text-sm font-body font-semibold hover:bg-surface-2"
        >
          Voir plus de suggestions
        </button>
      )}
      <RequestDrawer item={selected} onClose={() => setSelected(null)} />
    </section>
  );
}
