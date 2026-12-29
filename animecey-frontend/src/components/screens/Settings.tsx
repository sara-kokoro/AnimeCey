import { useQuery } from "@tanstack/react-query";
import { Link } from "@/lib/router";
import {
  User,
  Crown,
  ArrowUpRight,
  Play,
  Flame,
  Sparkles,
  CalendarDays,
  Bell,
  Heart,
  Bookmark,
  ChevronRight,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { AnimeGrid } from "@/components/anime/AnimeGrid";
import { fetchTopWeek, fetchTopRated } from "@/api/animes";
import { fetchContinueWatching } from "@/api/users";
import { useAuthStore } from "@/stores/auth";
export default function Settings() {
  const { user, isAuthenticated } = useAuthStore();
  const top = useQuery({ queryKey: ["top-week"], queryFn: fetchTopWeek });
  const recommended = useQuery({ queryKey: ["top-rated"], queryFn: fetchTopRated });
  const continuing = useQuery({
    queryKey: ["continue-watching"],
    queryFn: fetchContinueWatching,
    enabled: isAuthenticated,
  });
  const history: Record<string, unknown>[] = Array.isArray(continuing.data)
    ? continuing.data
    : (continuing.data?.items ?? []);
  return (
    <div className="min-h-screen bg-background editorial-page">
      <Navbar />
      <main className="editorial-shell">
        <p className="eyebrow">Ton espace Magi</p>
        <header className="catalogue-intro mt-6">
          <h1>
            À ta façon<span className="text-primary">.</span>
          </h1>
          <p className="text-muted-foreground mt-4 text-sm">
            Tes envies, tes découvertes, ton prochain épisode. Tout commence ici.
          </p>
        </header>
        <div className="grid md:grid-cols-2 gap-5">
          <Link to="/profile" className="editorial-panel flex items-center gap-5 !mb-0">
            <span className="w-16 h-16 rounded-2xl bg-primary/15 flex items-center justify-center text-primary shrink-0">
              <User size={28} />
            </span>
            <div className="flex-1 min-w-0">
              <h2 className="font-black text-xl">
                {user?.username ? `Salut, ${user.username}` : "Mon profil"}
              </h2>
              <p className="mt-2">Watchlist, favoris et historique. Ton cinéma personnel.</p>
              <div className="flex gap-4 mt-3 text-xs font-extrabold text-primary">
                <span className="flex gap-1 items-center">
                  <Bookmark size={13} />
                  Watchlist
                </span>
                <span className="flex gap-1 items-center">
                  <Heart size={13} />
                  Favoris
                </span>
              </div>
            </div>
            <ChevronRight className="shrink-0" size={20} />
          </Link>
          <div className="editorial-panel community-teaser !mb-0">
            <div className="flex items-center justify-between">
              <Crown className="text-primary" size={28} />
              <span className="story-chip">Bientôt · Soon</span>
            </div>
            <h2 className="font-black text-xl mt-4">Magi Premium</h2>
            <p className="mt-2">
              La prochaine dimension de ton expérience. On te donne rendez-vous bientôt.
            </p>
            <p className="!text-[10px] mt-3">
              Pas encore disponible. Aucun paiement pour le moment.
            </p>
          </div>
        </div>
        <section className="mt-10">
          <h2 className="section-label !text-xl">
            <Play />
            Continuer à regarder
          </h2>
          {!isAuthenticated ? (
            <Link to="/auth" className="editorial-panel flex items-center justify-between gap-3">
              <div>
                <h3>On reprend où tu en étais ?</h3>
                <p className="mt-2">Connecte-toi pour retrouver tes épisodes en cours.</p>
              </div>
              <ArrowUpRight className="text-primary shrink-0" />
            </Link>
          ) : continuing.isLoading ? (
            <p className="text-sm text-muted-foreground">Chargement de tes épisodes…</p>
          ) : continuing.isError ? (
            <p className="text-sm text-muted-foreground">Tes épisodes n'ont pas pu être chargés.</p>
          ) : history.length ? (
            <div className="grid md:grid-cols-3 gap-4">
              {history.map((item, i) => (
                <Link
                  key={String(item["id"] ?? i)}
                  to={
                    item["episode_id"] != null
                      ? `/watch/${String(item["episode_id"])}`
                      : `/anime/${String(item["anime_id"] ?? item["id"])}`
                  }
                  className="editorial-panel flex items-center gap-3"
                >
                  <Play className="text-primary shrink-0" />
                  <div>
                    <h3 className="!text-base">
                      {String(item["anime_title"] ?? item["title"] ?? "Reprendre la lecture")}
                    </h3>
                    {item["episode_number"] != null && (
                      <p>Épisode {String(item["episode_number"])}</p>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Ton prochain marathon commence dans le catalogue.
            </p>
          )}
        </section>
        <section className="mt-10">
          <h2 className="section-label !text-xl">
            <Sparkles />
            Recommandations
          </h2>
          <p className="text-sm text-muted-foreground mb-5">
            Bien notés, tous univers confondus. Des valeurs sûres pour ce soir.
          </p>
          {recommended.isLoading ? (
            <div className="h-40 shimmer rounded-xl" />
          ) : recommended.isError ? (
            <p className="text-sm text-muted-foreground">
              Les recommandations sont momentanément indisponibles.
            </p>
          ) : (
            <AnimeGrid
              animes={(recommended.data ?? []).slice(0, 6)}
              emptyMessage="Les prochaines découvertes arrivent."
            />
          )}
        </section>
        <section className="mt-10">
          <h2 className="section-label !text-xl">
            <Flame />
            Les plus regardés
          </h2>
          <p className="text-sm text-muted-foreground mb-5">
            Animés, films et séries : le top de la semaine Magi.
          </p>
          {top.isLoading ? (
            <div className="h-40 shimmer rounded-xl" />
          ) : top.isError ? (
            <p className="text-sm text-muted-foreground">
              Le classement est momentanément indisponible.
            </p>
          ) : (
            <AnimeGrid
              animes={(top.data ?? []).slice(0, 6)}
              emptyMessage="Le classement arrive bientôt."
            />
          )}
        </section>
        <div className="grid sm:grid-cols-2 gap-4 mt-10">
          <Link to="/calendrier" className="editorial-panel flex items-center gap-3 !mb-0">
            <CalendarDays className="text-primary" />
            <span className="font-extrabold text-sm">Calendrier des sorties</span>
            <ArrowUpRight size={17} className="ml-auto" />
          </Link>
          <Link to="/notifications" className="editorial-panel flex items-center gap-3 !mb-0">
            <Bell className="text-primary" />
            <span className="font-extrabold text-sm">Mes notifications</span>
            <ArrowUpRight size={17} className="ml-auto" />
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
