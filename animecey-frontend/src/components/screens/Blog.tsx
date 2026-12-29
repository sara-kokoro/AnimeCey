import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  ArrowRight,
  Sparkles,
  Newspaper,
  Flame,
  Film,
  Tv,
  Clapperboard,
  Send,
  RefreshCw,
} from "lucide-react";
import { Link, useSearchParams } from "@/lib/router";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Seo } from "@/components/Seo";
import { AdSlot } from "@/components/ads/AdSlot";
import { BlogCard, formatBlogDate } from "@/components/blog/BlogCard";
import { fetchBlogPosts, mediaUrl } from "@/api/blog";
import { fetchTopWeek } from "@/api/animes";
import { SOCIAL } from "@/config/social";
import cinema from "@/assets/cinema-editorial.png.asset.json";
import logo from "@/assets/magi-community-logo.png.asset.json";
import { classifyPost } from "@/components/blog/classifyPost";

const tabs = [
  { name: "Tout le journal", value: "all", icon: Newspaper },
  { name: "Animés", value: "anime", icon: Sparkles },
  { name: "Films", value: "film", icon: Film },
  { name: "Séries", value: "serie", icon: Tv },
  { name: "La vie de Magi", value: "magi", icon: Clapperboard },
];
export default function Blog() {
  const [search, setSearch] = useSearchParams();
  const page = Math.max(1, Number(search.get("page")) || 1);
  const filter = search.get("univers") ?? "all";
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["blog", "list", page],
    queryFn: () => fetchBlogPosts(page, 12),
    staleTime: 120_000,
  });
  const top = useQuery({ queryKey: ["top-week"], queryFn: fetchTopWeek });
  const items = (data?.items ?? []).filter((p) => filter === "all" || classifyPost(p) === filter);
  const featured = items[0];
  return (
    <div className="min-h-screen bg-background editorial-page">
      <Seo
        title="Le journal — Animés, films & séries | Magi-Stream"
        description="Des histoires à regarder. Des histoires à partager. Toute l'actualité et les guides Magi-Stream."
        path="/blog"
      />
      <Navbar />
      <main className="editorial-shell">
        <div className="eyebrow">Le média de tous tes univers</div>
        <header className="editorial-intro">
          <h1 className="editorial-heading">
            Le journal<span className="text-primary">.</span>
            <br />
            <em>Pas juste du streaming.</em>
          </h1>
          <p>
            Des histoires à regarder. Des histoires à partager.
            <br />
            Animés, films, séries : on en parle ici.
          </p>
          <svg className="editorial-orbit" viewBox="0 0 200 200" fill="none" aria-hidden="true">
            <ellipse
              cx="100"
              cy="100"
              rx="88"
              ry="35"
              stroke="currentColor"
              strokeWidth="1"
              transform="rotate(-35 100 100)"
            />
            <ellipse cx="100" cy="100" rx="75" ry="66" stroke="currentColor" strokeWidth="1" />
            <path d="M90 66L133 100L90 133V66Z" fill="currentColor" />
            <path
              d="M157 28L162 42L176 47L162 52L157 66L152 52L138 47L152 42Z"
              fill="currentColor"
            />
            <circle cx="28" cy="130" r="5" fill="currentColor" />
          </svg>
        </header>
        <nav className="editorial-tabs" aria-label="Univers du journal">
          {tabs.map(({ name, value, icon: Icon }) => (
            <button
              key={value}
              className={filter === value ? "active" : ""}
              onClick={() => setSearch({ univers: value })}
              aria-pressed={filter === value}
            >
              <Icon size={15} />
              {name}
            </button>
          ))}
        </nav>
        <div className="editorial-layout">
          <section className="min-w-0">
            <div className="section-label">
              <Flame /> À la une{" "}
              <span className="ml-auto text-[10px] uppercase tracking-widest text-muted-foreground">
                La sélection Magi
              </span>
            </div>
            {isLoading ? (
              <div className="h-[405px] rounded-3xl shimmer" aria-label="Chargement des articles" />
            ) : isError ? (
              <div className="editorial-panel">
                <h2 className="text-xl font-black">Le journal fait une petite pause.</h2>
                <p className="mt-3">
                  Les articles n'ont pas pu être chargés. Réessaie dans un instant.
                </p>
                <button className="cta" onClick={() => void refetch()}>
                  <RefreshCw size={15} />
                  Réessayer
                </button>
              </div>
            ) : featured ? (
              <Link to={`/blog/${featured.slug}`} className="feature-story">
                <img
                  src={featured.cover_url ? mediaUrl(featured.cover_url) : cinema.url}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = cinema.url;
                  }}
                  alt=""
                  fetchPriority="high"
                />
                <div className="absolute top-6 left-6 story-chip">À la une</div>
                <span className="absolute top-6 right-6 rounded-full border border-foreground/30 p-2">
                  <ArrowUpRight size={18} />
                </span>
                <div className="feature-story-content">
                  <div className="text-[10px] tracking-[2px] uppercase font-extrabold text-primary">
                    {classifyPost(featured) === "anime" ? "Culture animé" : "Culture écran"} · Le
                    décryptage
                  </div>
                  <h2>{featured.title}</h2>
                  <div className="story-meta">
                    <span>{featured.author}</span>
                    <span>·</span>
                    <span>{formatBlogDate(featured.published_at)}</span>
                    <ArrowRight size={16} className="ml-auto text-primary" />
                  </div>
                </div>
              </Link>
            ) : (
              <div className="editorial-panel">
                <Newspaper className="text-primary mb-3" />
                <h2 className="font-black text-xl">La prochaine histoire arrive.</h2>
                <p className="mt-2">
                  Aucun article dans cet univers sur cette page. Explore tout le journal ou reviens
                  bientôt.
                </p>
                <button className="cta" onClick={() => setSearch({})}>
                  Tout le journal
                </button>
              </div>
            )}
            {items.length > 1 && (
              <>
                <div className="section-label mt-8">
                  <Newspaper />
                  Le fil du journal
                  <span className="ml-auto text-[10px] text-muted-foreground">
                    À lire, à partager.
                  </span>
                </div>
                <div className="post-feed">
                  {items.slice(1).map((p) => (
                    <BlogCard key={p.id} post={p} />
                  ))}
                </div>
              </>
            )}
            {(data?.pages ?? 1) > 1 && (
              <div className="flex items-center justify-center gap-4 mt-8 text-xs font-bold">
                <button
                  disabled={page === 1}
                  onClick={() => setSearch({ univers: filter, page: String(page - 1) })}
                  className="border border-border rounded-full px-4 py-3 disabled:opacity-40"
                >
                  Précédent
                </button>
                <span>
                  {page} / {data?.pages}
                </span>
                <button
                  disabled={page >= (data?.pages ?? 1)}
                  onClick={() => setSearch({ univers: filter, page: String(page + 1) })}
                  className="border border-border rounded-full px-4 py-3 disabled:opacity-40"
                >
                  Suivant
                </button>
              </div>
            )}
          </section>
          <aside>
            <div className="editorial-panel community-teaser">
              <div className="flex items-center gap-3 mb-5">
                <img src={logo.url} alt="Magi-Stream" className="w-11 h-11 rounded-xl" />
                <span className="text-[10px] font-extrabold tracking-[2px] uppercase text-primary">
                  Le cercle Magi
                </span>
              </div>
              <h3>
                Les bonnes histoires
                <br />
                se partagent.
              </h3>
              <p className="mt-3">
                Les nouveautés, tes coups de cœur, et toute une communauté qui vibre comme toi.
              </p>
              <button
                onClick={() => window.dispatchEvent(new Event("magi:open-community"))}
                className="cta w-full"
              >
                <Send size={15} />
                Rejoins le cercle
                <ArrowUpRight size={15} />
              </button>
              <p className="text-center mt-3 text-[10px]">Animés. Films. Séries. Ensemble.</p>
            </div>
            <div className="editorial-panel">
              <div className="section-label">
                <Flame />
                Dans le radar
              </div>
              <h3>
                Ça se regarde
                <br />
                en ce moment.
              </h3>
              {top.isError && <p className="mt-4">Le radar revient bientôt.</p>}
              <div className="mt-5 space-y-5">
                {(top.data ?? []).slice(0, 3).map((a, i) => (
                  <Link to={`/anime/${a.id}`} key={a.id} className="flex items-center gap-3 group">
                    <span className="font-display text-3xl font-black text-muted-dim">
                      0{i + 1}
                    </span>
                    <img
                      src={a.poster_url}
                      alt=""
                      loading="lazy"
                      className="w-10 h-14 object-cover rounded-md"
                    />
                    <div className="min-w-0">
                      <p className="!text-foreground font-bold !leading-snug line-clamp-2 group-hover:!text-primary">
                        {a.title}
                      </p>
                      <p className="!text-[10px] mt-1">
                        {a.category === "anime" ? "Animé" : a.type === "film" ? "Film" : "Série"} ·{" "}
                        {a.year}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
              <Link
                to="/catalogue"
                className="flex items-center gap-2 text-primary text-xs font-bold mt-6"
              >
                Explorer le catalogue <ArrowRight size={14} />
              </Link>
            </div>
            <div className="editorial-panel">
              <Sparkles className="text-primary mb-3" />
              <h3>Pas d'idée pour ce soir ?</h3>
              <p className="mt-3">Laisse le hasard choisir ta prochaine obsession.</p>
              <button
                className="mt-5 flex items-center gap-2 text-primary text-xs font-bold"
                onClick={() => window.dispatchEvent(new Event("magi:open-surprise"))}
              >
                Surprends-moi
                <ArrowUpRight size={15} />
              </button>
            </div>
            <AdSlot slot="blog" />
          </aside>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 mt-14 py-8 border-t border-border">
          <span className="font-display font-black text-xl">
            Un écran. <span className="text-primary">Tous tes univers.</span>
          </span>
          <a
            href={SOCIAL.telegram}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-bold flex items-center gap-2"
          >
            La conversation continue sur Telegram <ArrowUpRight size={16} />
          </a>
        </div>
      </main>
      <Footer />
    </div>
  );
}
