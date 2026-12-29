import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Link, useParams } from "@/lib/router";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Seo } from "@/components/Seo";
import { AdSlot } from "@/components/ads/AdSlot";
import { BlogContent } from "@/components/blog/BlogContent";
import { BlogCard, formatBlogDate } from "@/components/blog/BlogCard";
import { fetchBlogPost, fetchBlogPosts, mediaUrl } from "@/api/blog";

export default function BlogPost() {
  const { slug } = useParams();
  const { data: post, isLoading, isError } = useQuery({
    queryKey: ["blog", "post", slug],
    queryFn: () => fetchBlogPost(slug as string),
    enabled: !!slug,
    staleTime: 2 * 60_000,
    retry: false,
  });
  const { data: more } = useQuery({
    queryKey: ["blog", "list", 1],
    queryFn: () => fetchBlogPosts(1, 12),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const others = (more?.items ?? []).filter((p) => p.slug !== slug).slice(0, 3);

  return (
    <div className="min-h-screen bg-background">
      {post && (
        <Seo
          title={`${post.title} | Blog Magi-Stream`}
          description={post.excerpt || post.title}
          path={`/blog/${post.slug}`}
          image={post.cover_url ? mediaUrl(post.cover_url) : undefined}
          type="article"
        />
      )}
      <Navbar />
      <main className="pt-20 pb-10 mx-auto max-w-3xl px-4 md:px-6">
        <Link to="/blog" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-primary-dim">
          <ArrowLeft className="w-4 h-4" /> Blog
        </Link>

        {isLoading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : isError || !post ? (
          <div className="mt-10 rounded-2xl bg-surface border border-border-subtle p-10 text-center">
            <h1 className="font-display font-bold text-xl">Article introuvable</h1>
            <p className="mt-2 text-sm text-muted-foreground">Cet article n'existe pas ou a été retiré.</p>
            <Link to="/blog" className="mt-5 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">
              Voir tous les articles
            </Link>
          </div>
        ) : (
          <article className="mt-6">
            {post.is_sponsored && (
              <p className="inline-flex rounded-full bg-primary/15 text-primary px-3 py-1 text-xs font-semibold">
                Article sponsorisé
              </p>
            )}
            <h1 className="mt-3 font-display font-extrabold text-3xl md:text-4xl leading-tight">{post.title}</h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Par {post.author} · {formatBlogDate(post.published_at)}
            </p>

            {post.cover_url && (
              <img
                src={mediaUrl(post.cover_url)}
                alt=""
                className="mt-6 w-full rounded-2xl border border-border-subtle object-cover max-h-[420px]"
              />
            )}

            <div className="mt-8">
              <BlogContent content={post.content} nofollowLinks={post.is_sponsored && !post.dofollow} />
            </div>

            {post.is_sponsored && (
              <p className="mt-8 rounded-xl bg-surface border border-border-subtle p-4 text-sm text-muted-foreground">
                Cet article est un contenu sponsorisé{post.sponsor_name ? ` publié pour ${post.sponsor_name}` : ""}.
              </p>
            )}

            <AdSlot slot="blog_article" className="mt-10" />
          </article>
        )}

        {others.length > 0 && (
          <section className="mt-14">
            <h2 className="font-display font-bold text-xl mb-4">À lire aussi</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {others.map((p) => (
                <BlogCard key={p.id} post={p} />
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
