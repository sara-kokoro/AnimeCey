import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Newspaper } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Seo } from "@/components/Seo";
import { AdSlot } from "@/components/ads/AdSlot";
import { BlogCard } from "@/components/blog/BlogCard";
import { fetchBlogPosts } from "@/api/blog";

const PER_PAGE = 12;

export default function Blog() {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["blog", "list", page],
    queryFn: () => fetchBlogPosts(page, PER_PAGE),
    staleTime: 2 * 60_000,
  });
  const items = data?.items ?? [];
  const pages = data?.pages ?? 1;

  return (
    <div className="min-h-screen bg-background">
      <Seo
        title="Blog Magi-Stream : actualités et guides sur les animés, films et séries"
        description="Guides, conseils et actualités sur les animés, les films et les séries : VF ou VOSTFR, genres, sorties de la saison. Le blog de Magi-Stream."
        path="/blog"
      />
      <Navbar />
      <main className="pt-20 pb-10 mx-auto max-w-7xl px-4 md:px-6">
        <header className="max-w-2xl">
          <h1 className="font-display font-extrabold text-3xl md:text-4xl">Le blog Magi-Stream</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
            Guides, conseils et actualités sur les animés, les films et les séries.
          </p>
        </header>

        <AdSlot slot="blog" className="mt-6" />

        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : isError ? (
          <p className="mt-10 text-sm text-muted-foreground">Les articles n'ont pas pu être chargés. Réessaie dans un instant.</p>
        ) : items.length === 0 ? (
          <div className="mt-10 rounded-2xl bg-surface border border-border-subtle p-10 text-center">
            <Newspaper className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
            <p className="text-sm text-muted-foreground">Aucun article pour le moment. Reviens bientôt.</p>
          </div>
        ) : (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((p) => (
              <BlogCard key={p.id} post={p} />
            ))}
          </div>
        )}

        {pages > 1 && (
          <div className="flex justify-center items-center gap-2 pt-10">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-4 py-2 rounded-full text-sm font-semibold bg-surface border border-border disabled:opacity-40"
            >
              Précédent
            </button>
            <span className="px-3 text-sm text-muted-foreground">
              Page {page} sur {pages}
            </span>
            <button
              disabled={page >= pages}
              onClick={() => setPage((p) => p + 1)}
              className="px-4 py-2 rounded-full text-sm font-semibold bg-surface border border-border disabled:opacity-40"
            >
              Suivant
            </button>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
