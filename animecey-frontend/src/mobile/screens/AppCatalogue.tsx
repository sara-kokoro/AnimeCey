/** Le catalogue de l'app. Chaque univers a sa propre mise en page ; tout l'état est dans l'adresse, le retour le retrouve. */
import { useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Loader2, Search, Shuffle, SlidersHorizontal, X } from "lucide-react";
import { fetchAnimes, type AnimeFilters } from "@/api/animes";
import { RequestSection } from "@/components/requests/RequestSection";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Link, useNavigate, useParams } from "@/lib/router";
import type { Anime } from "@/types";
import { Navbar } from "../AppBar";
import { art } from "../lib/api";
import { useQueryText } from "../lib/query";
import { Arch, Shelf, Ticket, meta } from "../rails";
import { Empty, Img, cta } from "../ui";

export type Universe = "tout" | "animes" | "films" | "series" | "japanime" | "acteurs";
const UNIVERSES: { id: Universe; label: string; title: string; q: Pick<AnimeFilters, "type" | "category"> }[] = [
  { id: "tout", label: "Tout", title: "Trouve ta prochaine obsession.", q: {} },
  { id: "animes", label: "Animés", title: "Les animés.", q: { category: "anime", type: "serie" } },
  { id: "films", label: "Films", title: "Le grand écran, dans ta main.", q: { type: "film" } },
  { id: "series", label: "Séries", title: "Encore un épisode. Promis.", q: { type: "serie", category: "live" } },
  { id: "japanime", label: "Films japanime", title: "L'animation japonaise, version longue.", q: { type: "film", category: "anime" } },
  { id: "acteurs", label: "Vrais acteurs", title: "Films et séries, en chair et en os.", q: { category: "live" } },
];
const GENRES = ["Action", "Aventure", "Comédie", "Drame", "Fantasy", "Horreur", "Mystère", "Romance", "Sci-Fi", "Shonen", "Seinen", "Slice of Life", "Sports", "Surnaturel", "Thriller", "Mecha", "Isekai", "Musique", "Psychologique", "Ecchi"];
const YEARS = Array.from({ length: 12 }, (_, i) => String(new Date().getFullYear() - i));
const FILTERS: { key: string; label: string; options: [string, string][] }[] = [
  { key: "sort", label: "Trier par", options: [["", "A à Z"], ["za", "Z à A"], ["score", "Mieux notés"], ["recent", "Récents"]] },
  { key: "language", label: "Langue", options: [["", "Toutes"], ["VF", "VF"], ["VOSTFR", "VOSTFR"], ["BOTH", "VF et VOSTFR"]] },
  { key: "status", label: "Statut", options: [["", "Tous"], ["ongoing", "En cours"], ["completed", "Terminé"], ["upcoming", "À venir"]] },
  { key: "year", label: "Année", options: [["", "Toutes"], ...YEARS.map((y): [string, string] => [y, y])] },
];
const up = { initial: { opacity: 0, y: 36 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "0px 0px 60px 0px" }, transition: { type: "spring", stiffness: 190, damping: 24 } } as const;

function Poster({ a, tall }: { a: Anime; tall?: boolean }) {
  return (
    <Link to={`/anime/${a.id}`} aria-label={a.title} className={`relative block overflow-hidden bg-surface active:scale-[.96] transition-transform ${tall ? "aspect-[5/8] rounded-[28px]" : "aspect-[2/3] rounded-[20px]"}`}>
      <Img src={a.poster_url} className="absolute inset-0 w-full h-full object-cover" />
      {tall && <><span className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-background/95 to-transparent" /><span className="absolute inset-x-4 bottom-4"><span className="font-display font-black text-[19px] leading-tight line-clamp-2">{a.title}</span><span className="block mt-1 text-[12.5px] font-semibold text-foreground/80">{[a.year, a.score && `★ ${a.score}`].filter(Boolean).join(" · ")}</span></span></>}
    </Link>
  );
}
function Banner({ a }: { a: Anime }) {
  return (
    <Link to={`/anime/${a.id}`} className="relative block aspect-[16/10] rounded-[30px] overflow-hidden bg-surface active:scale-[.98] transition-transform">
      <Img src={art(a)} className="absolute inset-0 w-full h-full object-cover" />
      <span className="absolute inset-0 bg-linear-to-t from-background via-background/20 to-transparent" />
      <span className="absolute inset-x-5 bottom-5"><span className="font-display font-black text-[27px] leading-[1.04] tracking-[-.9px] line-clamp-2">{a.title}</span><span className="block mt-1.5 text-[14px] font-semibold text-foreground/80">{meta(a)}</span></span>
    </Link>
  );
}

function Layout({ u, items }: { u: Universe; items: Anime[] }) {
  if (u === "films") return <div className="space-y-4">{items.map((a) => <motion.div key={a.id} {...up}><Ticket a={a} /></motion.div>)}</div>;
  if (u === "series") return <div className="grid grid-cols-2 gap-x-4 gap-y-8">{items.map((a) => <motion.div key={a.id} {...up}><Shelf a={a} /></motion.div>)}</div>;
  if (u === "japanime") return <div className="grid grid-cols-2 gap-x-5 gap-y-9">{items.map((a) => <motion.div key={a.id} {...up}><Arch a={a} /></motion.div>)}</div>;
  if (u === "animes")
    return <div className="grid grid-cols-2 gap-3.5 items-start">{[0, 1].map((col) => <div key={col} className={`space-y-3.5 ${col ? "mt-14" : ""}`}>{items.filter((_, i) => i % 2 === col).map((a) => <motion.div key={a.id} {...up}><Poster a={a} tall /></motion.div>)}</div>)}</div>;
  // Tout : une grande image puis six affiches, en boucle.
  return <div className="grid grid-cols-3 gap-3">{items.map((a, i) => <motion.div key={a.id} {...up} className={i % 7 ? "" : "col-span-3 my-1"}>{i % 7 ? <Poster a={a} /> : <Banner a={a} />}</motion.div>)}</div>;
}

export default function AppCatalogue({ preset }: { preset?: Universe }) {
  const nav = useNavigate();
  const { slug } = useParams();
  const param = useQueryText();
  const genre = slug ? decodeURIComponent(slug) : param("genre");
  const cat = param("category");
  const asked = param("u") as Universe | "";
  const u: Universe = asked && UNIVERSES.some((x) => x.id === asked) ? asked : preset ?? (cat === "live" ? "acteurs" : cat === "anime" ? "animes" : "tout");
  const universe = UNIVERSES.find((x) => x.id === u)!;
  const [text, setText] = useState(() => param("q"));
  const [sheet, setSheet] = useState(false);
  const q = param("q");

  const go = (patch: Record<string, string>) => {
    const next: Record<string, string> = { u, genre, q, ...Object.fromEntries(FILTERS.map((f) => [f.key, param(f.key)])), ...patch };
    const s = new URLSearchParams(Object.entries(next).filter(([k, v]) => v && !(k === "u" && v === "tout"))).toString();
    nav(`/catalogue${s ? `?${s}` : ""}`, { replace: true });
  };
  useEffect(() => {
    if (text.trim() === q) return;
    const t = setTimeout(() => go({ q: text.trim() }), 320);
    return () => clearTimeout(t);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  const sort = param("sort");
  const filters: AnimeFilters = {
    limit: 24, sort: sort === "score" || sort === "recent" || sort === "za" ? sort : "az",
    ...universe.q, ...(cat && !asked && preset ? { category: cat } : {}),
    genre: genre || undefined, language: param("language") || undefined, status: param("status") || undefined, year: Number(param("year")) || undefined, q: q || undefined,
  };
  const list = useInfiniteQuery({
    queryKey: ["app-catalogue", filters],
    queryFn: ({ pageParam }) => fetchAnimes({ ...filters, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
  });
  const items = useMemo(() => { const seen = new Set<number>(); return (list.data?.pages ?? []).flatMap((p) => p.items).filter((a) => !seen.has(a.id) && seen.add(a.id)); }, [list.data]);
  const total = list.data?.pages[0]?.total ?? 0;
  const active = FILTERS.filter((f) => param(f.key)).length;

  const end = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = list;
  useEffect(() => {
    if (!end.current || !hasNextPage || isFetchingNextPage) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) void fetchNextPage(); }, { rootMargin: "900px" });
    io.observe(end.current);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, items.length]);
  const chosen = useRef<HTMLButtonElement>(null);
  useEffect(() => { const el = chosen.current; el?.parentElement?.scrollTo({ left: el.offsetLeft - (el.parentElement.clientWidth - el.offsetWidth) / 2, behavior: "smooth" }); }, [u]);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pb-40" style={{ paddingTop: "calc(env(safe-area-inset-top,0px) + 84px)" }}>
        <div className="px-5 min-h-[92px] flex items-end">
          <AnimatePresence mode="wait" initial={false}><motion.h1 key={genre || u} initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.22 }} className="font-display font-black text-[38px] leading-[1.02] tracking-[-1.5px]">{genre || universe.title}</motion.h1></AnimatePresence>
        </div>
        <div className="sticky z-30 mt-6 py-3 bg-background/92 backdrop-blur-xl" style={{ top: "calc(env(safe-area-inset-top,0px) + 60px)" }}>
          <div className="px-5 flex gap-2.5">
            <label className="flex-1 min-w-0 h-13 rounded-2xl bg-surface border border-border px-4 flex items-center gap-3 focus-within:border-primary transition-colors"><Search className="w-5 h-5 text-primary shrink-0" /><input aria-label="Rechercher dans le catalogue" value={text} onChange={(e) => setText(e.target.value)} placeholder="Un titre ?" className="w-full min-w-0 h-full bg-transparent outline-hidden text-[16px]" />{text && <button aria-label="Effacer" onClick={() => setText("")} className="w-9 h-9 -mr-2 grid place-items-center shrink-0"><X className="w-4 h-4" /></button>}</label>
            <button onClick={() => setSheet(true)} aria-label="Filtrer et trier" className={`relative shrink-0 w-13 h-13 rounded-2xl grid place-items-center border active:scale-90 transition-transform ${active || genre ? "bg-primary text-primary-foreground border-primary" : "bg-surface border-border"}`}><SlidersHorizontal className="w-5 h-5" /></button>
            <button onClick={() => window.dispatchEvent(new Event("magi:open-surprise"))} aria-label="Un titre au hasard" className="shrink-0 w-13 h-13 rounded-2xl grid place-items-center bg-surface border border-border active:scale-90 active:rotate-12 transition-transform"><Shuffle className="w-5 h-5 text-primary" /></button>
          </div>
          <div role="tablist" aria-label="Univers" className="relative mt-3 px-5 flex gap-1 overflow-x-auto no-scrollbar">
            {UNIVERSES.map((x) => (
              <button key={x.id} ref={x.id === u ? chosen : undefined} role="tab" aria-selected={x.id === u} onClick={() => go({ u: x.id })} className={`relative shrink-0 h-11 px-4 font-extrabold text-[15px] transition-colors duration-200 ${x.id === u ? "text-primary-foreground" : "text-foreground/75"}`}>
                {x.id === u && <motion.span layoutId="universe" transition={{ type: "spring", stiffness: 380, damping: 32 }} className="absolute inset-0 rounded-full bg-primary" />}<span className="relative">{x.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="px-5 pt-4">
          <div className="min-h-9 flex items-center gap-2 text-[14px] font-semibold text-muted-foreground"><span className="flex-1">{list.isLoading ? "" : `${total} titre${total > 1 ? "s" : ""}`}</span>{genre && <button onClick={() => go({ genre: "" })} className="h-9 px-3.5 rounded-full bg-surface border border-border text-foreground flex items-center gap-2">{genre}<X className="w-3.5 h-3.5" /></button>}<Link to="/genres" className="h-9 flex items-center font-extrabold text-primary">Les genres</Link></div>
          <div className={`mt-4 transition-opacity duration-300 ${list.isPlaceholderData ? "opacity-40" : ""}`}>
            {list.isLoading ? <div className="grid grid-cols-3 gap-3"><div className="col-span-3 aspect-[16/10] rounded-[30px] shimmer" />{Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-[2/3] rounded-[20px] shimmer" />)}</div>
              : list.isError ? <Empty pose="hors-ligne" title="Le catalogue ne répond pas." text="Vérifie ta connexion, puis réessaie."><button className={cta} onClick={() => void list.refetch()}>Réessayer</button></Empty>
              : items.length ? <motion.div key={u} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}><Layout u={u} items={items} /></motion.div>
              : <Empty eyes="sad" title="Rien trouvé." text="Enlève un filtre ou essaie un autre mot."><button className={cta} onClick={() => { setText(""); nav("/catalogue", { replace: true }); }}>Tout afficher</button></Empty>}
          </div>
          <div ref={end} className="h-16 grid place-items-center">{isFetchingNextPage && <Loader2 className="w-7 h-7 animate-spin text-primary" />}</div>
          {!list.isLoading && q.length >= 2 && !hasNextPage && <RequestSection q={q} hasResults={total > 0} />}
        </div>
      </main>

      <Drawer open={sheet} onOpenChange={setSheet} shouldScaleBackground={false}>
        <DrawerContent className="z-[70] bg-surface rounded-t-[32px] max-h-[88dvh]">
          <div className="px-5 pt-4 flex items-center justify-between"><DrawerTitle className="font-display font-black text-[26px] tracking-[-.6px]">Affiner</DrawerTitle><DrawerDescription className="sr-only">Trier et filtrer le catalogue</DrawerDescription>{(active > 0 || genre) && <button onClick={() => go({ genre: "", ...Object.fromEntries(FILTERS.map((f) => [f.key, ""])) })} className="h-11 font-extrabold text-primary">Tout effacer</button>}</div>
          <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-4">
            {[...FILTERS, { key: "genre", label: "Genre", options: [["", "Tous"], ...GENRES.map((g): [string, string] => [g, g])] as [string, string][] }].map((f) => {
              const value = f.key === "genre" ? genre : (param(f.key));
              return <fieldset key={f.key} className="mt-6"><legend className="font-extrabold text-[16px]">{f.label}</legend><div className="mt-3 flex flex-wrap gap-2">{f.options.map(([v, l]) => { const on = value.toLowerCase() === v.toLowerCase(); return <button key={v} aria-pressed={on} onClick={() => go({ [f.key]: v })} className={`h-11 px-4 rounded-full font-bold text-[14.5px] flex items-center gap-1.5 transition-colors ${on ? "bg-primary text-primary-foreground" : "bg-background border border-border"}`}>{on && <Check className="w-4 h-4" />}{l}</button>; })}</div></fieldset>;
            })}
          </div>
          <div className="px-5 pt-3 border-t border-border" style={{ paddingBottom: "calc(env(safe-area-inset-bottom,0px) + 16px)" }}><button onClick={() => setSheet(false)} className={cta}>Voir {total} titre{total > 1 ? "s" : ""}</button></div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
