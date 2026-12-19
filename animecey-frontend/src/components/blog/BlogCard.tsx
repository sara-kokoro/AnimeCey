import { Newspaper } from "lucide-react";
import { Link } from "@/lib/router";
import { mediaUrl, type BlogCardData } from "@/api/blog";

export function formatBlogDate(iso: string | null): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  } catch {
    return "";
  }
}

/** Carte d'un article : image (ou bloc de couleur), titre, résumé, date. */
export function BlogCard({ post }: { post: BlogCardData }) {
  return (
    <Link
      to={`/blog/${post.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl bg-surface border border-border-subtle hover:border-primary/50 transition-colors"
    >
      <div className="aspect-[16/9] bg-surface-2 overflow-hidden">
        {post.cover_url ? (
          <img
            src={mediaUrl(post.cover_url)}
            alt=""
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-primary/60">
            <Newspaper className="w-10 h-10" />
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2 p-4 flex-1">
        {post.is_sponsored && (
          <span className="self-start rounded-full bg-primary/15 text-primary px-2.5 py-0.5 text-xs font-semibold">
            Sponsorisé
          </span>
        )}
        <h3 className="font-display font-bold text-base md:text-lg leading-snug text-foreground">{post.title}</h3>
        {post.excerpt && <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3">{post.excerpt}</p>}
        <p className="mt-auto pt-2 text-xs text-muted-dim">{formatBlogDate(post.published_at)}</p>
      </div>
    </Link>
  );
}

export default BlogCard;
