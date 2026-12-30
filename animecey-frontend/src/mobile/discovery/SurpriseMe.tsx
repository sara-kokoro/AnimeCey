import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Shuffle,
  Sparkles,
  Film,
  Tv,
  X,
  Heart,
  BookmarkPlus,
  Play,
  ArrowRight,
  Loader2,
} from "lucide-react";
import { Drawer, DrawerContent, DrawerTitle, DrawerDescription } from "@/components/ui/drawer";
import { fetchEpisodes } from "@/api/episodes";
import { playbackTarget } from "@/components/discovery/playbackTarget";
import { fetchAnimes } from "@/api/animes";
import { addFavorite, addToWatchlist } from "@/api/users";
import { useAuthStore } from "@/stores/auth";
import { Link, useLocation, useNavigate } from "@/lib/router";
import { chooseTitle, matchingTitles, type DiscoveryKind } from "@/components/discovery/randomTitle";
import type { Anime } from "@/types";
import { toast } from "sonner";
const kinds = [
  { id: "anime", label: "Un animé", icon: Sparkles },
  { id: "film", label: "Un film", icon: Film },
  { id: "serie", label: "Une série", icon: Tv },
] as const;
export function SurpriseMe() {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<DiscoveryKind>("anime");
  const [title, setTitle] = useState<Anime>();
  const [saved, setSaved] = useState({ favorite: false, watchlist: false });
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuthStore();
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["surprise", kind],
    queryFn: () =>
      fetchAnimes({
        category: kind === "anime" ? "anime" : "live",
        ...(kind !== "anime" ? { type: kind } : {}),
        limit: 100,
        sort: "recent",
      }),
    enabled: open,
    staleTime: 60000,
  });
  useEffect(() => {
    const show = () => {
      setOpen(true);
      setTitle(undefined);
    };
    window.addEventListener("magi:open-surprise", show);
    return () => window.removeEventListener("magi:open-surprise", show);
  }, []);
  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  const watch = useMutation({
    mutationFn: async () => {
      if (!title) throw new Error("Aucun titre");
      const episodes = await fetchEpisodes(title.id, title.languages_available?.[0] ?? "VOSTFR", 1);
      return playbackTarget(title.id, episodes);
    },
    onSuccess: (target) => {
      setOpen(false);
      navigate(target);
    },
    onError: () => {
      if (title) {
        setOpen(false);
        navigate(`/anime/${title.id}`);
      }
    },
  });
  const save = useMutation({
    mutationFn: async (action: "favorite" | "watchlist") => {
      if (!title) throw new Error("Aucun titre");
      return action === "favorite" ? addFavorite(title.id) : addToWatchlist(title.id, "planned");
    },
    onSuccess: (_, action) => {
      setSaved((s) => ({ ...s, [action]: true }));
      void qc.invalidateQueries({ queryKey: [action === "favorite" ? "favorites" : "watchlist-app"] });
      toast.success(action === "favorite" ? "Ajouté à tes favoris !" : "Ajouté à ta watchlist !");
    },
    onError: () => toast.error("L'ajout n'a pas pu être enregistré. Réessaie."),
  });
  const pick = () => {
    setTitle(chooseTitle(matchingTitles(data?.items ?? [], kind), title?.id));
    setSaved({ favorite: false, watchlist: false });
  };
  const persist = (action: "favorite" | "watchlist") => {
    if (!isAuthenticated) {
      setOpen(false);
      navigate("/auth");
      return;
    }
    save.mutate(action);
  };
  if (["/watch", "/admin", "/auth"].some((p) => pathname.startsWith(p))) return null;
  return (
    <>
      <div className="floating-tools">
        <button
          className="floating-button"
          onClick={() => {
            setOpen(true);
            setTitle(undefined);
          }}
        >
          <Shuffle size={18} />
          Surprends-moi<span className="hidden sm:inline text-lg">↗</span>
        </button>
      </div>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="mx-auto max-w-xl rounded-t-[30px] bg-surface p-6 pb-8 h-[75dvh] max-h-[75dvh] overflow-y-auto magi-surprise z-[70]">
          <button
            className="sheet-close"
            aria-label="Fermer la découverte"
            onClick={() => setOpen(false)}
          >
            <X size={16} />
          </button>
          <div className="text-center mt-5">
            <div className="inline-flex items-center justify-center rounded-2xl bg-primary/15 text-primary w-14 h-14 mb-4">
              <Shuffle size={26} />
            </div>
            <DrawerTitle className="font-display font-black text-3xl">
              {title ? "Pourquoi pas celui-là ?" : "On change le programme ?"}
            </DrawerTitle>
            <DrawerDescription className="mt-3">
              {title
                ? "Le hasard a du goût. Et toi ?"
                : "Choisis ton univers. On s'occupe du reste."}
            </DrawerDescription>
          </div>
          <div className="flex gap-2 mt-6">
            {kinds.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                aria-pressed={kind === id}
                onClick={() => {
                  setKind(id);
                  setTitle(undefined);
                }}
                className={`flex-1 flex items-center justify-center gap-2 rounded-xl border py-3 text-xs font-extrabold ${kind === id ? "bg-primary text-primary-foreground border-primary" : "border-border bg-background"}`}
              >
                <Icon size={16} />
                {label}
              </button>
            ))}
          </div>
          {title ? (
            <div className="mt-6">
              <div className="flex gap-5 bg-background rounded-2xl p-4 border border-border">
                <img
                  src={title.poster_url}
                  alt={`Affiche de ${title.title}`}
                  className="w-28 h-40 object-cover rounded-xl"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] text-primary font-extrabold uppercase tracking-widest">
                    Le choix du hasard
                  </div>
                  <h3 className="font-display text-xl font-black leading-tight mt-2">
                    {title.title}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-2">
                    {title.year} · {title.score}/10
                  </p>
                  <p className="text-xs text-muted-foreground line-clamp-3 mt-3 leading-relaxed">
                    {title.synopsis}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-4">
                <button
                  disabled={save.isPending || saved.favorite}
                  className="border border-border py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                  onClick={() => persist("favorite")}
                >
                  <Heart size={16} />
                  {saved.favorite ? "Dans tes favoris" : "Favoris"}
                </button>
                <button
                  disabled={save.isPending || saved.watchlist}
                  className="border border-border py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                  onClick={() => persist("watchlist")}
                >
                  <BookmarkPlus size={16} />
                  {saved.watchlist ? "Dans ta watchlist" : "À regarder plus tard"}
                </button>
              </div>
              <button
                disabled={watch.isPending}
                onClick={() => watch.mutate()}
                className="w-full flex items-center justify-center gap-2 bg-primary text-primary-foreground font-extrabold rounded-xl py-4 mt-3 text-sm disabled:opacity-50"
              >
                {watch.isPending ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <Play size={17} fill="currentColor" />
                )}
                Regarder maintenant
              </button>
              <button
                disabled={save.isPending}
                onClick={pick}
                className="w-full flex justify-center items-center gap-2 mt-4 text-sm font-bold text-muted-foreground"
              >
                <Shuffle size={15} />
                Non, un autre
              </button>
            </div>
          ) : (
            <div className="mt-6">
              {isError ? (
                <>
                  <p className="text-xs text-center text-muted-foreground">
                    Le catalogue est indisponible pour le moment.
                  </p>
                  <button
                    onClick={() => void refetch()}
                    className="w-full border border-border rounded-xl py-3 mt-3 font-bold text-sm"
                  >
                    Réessayer
                  </button>
                </>
              ) : (
                <>
                  <button
                    disabled={isLoading || !matchingTitles(data?.items ?? [], kind).length}
                    onClick={pick}
                    className="flex justify-center items-center gap-2 w-full rounded-xl bg-primary text-primary-foreground py-4 font-extrabold text-sm disabled:opacity-40"
                  >
                    {isLoading ? (
                      <Loader2 size={17} className="animate-spin" />
                    ) : (
                      <Sparkles size={17} />
                    )}
                    Voyons voir
                    <ArrowRight size={17} />
                  </button>
                  {!isLoading && !matchingTitles(data?.items ?? [], kind).length && (
                    <p className="text-center text-xs text-muted-foreground mt-4">
                      Aucun titre disponible dans cet univers pour le moment.
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </DrawerContent>
      </Drawer>
    </>
  );
}
