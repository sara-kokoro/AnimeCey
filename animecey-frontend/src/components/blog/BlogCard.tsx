import { ArrowUpRight, Share2, Sparkles } from "lucide-react";
import { Link } from "@/lib/router";
import { mediaUrl, type BlogCardData } from "@/api/blog";
import { toast } from "sonner";
import cinema from "@/assets/cinema-editorial.png.asset.json";
export function formatBlogDate(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}
export function BlogCard({ post }: { post: BlogCardData }) {
  const share = async () => {
    const url = `${window.location.origin}/blog/${encodeURIComponent(post.slug)}`;
    try {
      if (navigator.share) await navigator.share({ title: post.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success("Lien copié. À toi de le partager !");
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError"))
        toast.error("Le partage n'est pas disponible ici.");
    }
  };
  return (
    <article className="post-card">
      <div className="post-author">
        <span className="post-author-icon">
          <Sparkles size={16} />
        </span>
        <div>
          <p className="text-xs font-extrabold">{post.author}</p>
          <p className="text-[10px] text-muted-foreground mt-1">
            {formatBlogDate(post.published_at)}
          </p>
        </div>
        <span className="ml-auto text-[9px] font-extrabold tracking-widest uppercase rounded-full border border-border px-3 py-1 text-primary">
          {post.is_sponsored ? "Sponsorisé" : "Le journal"}
        </span>
      </div>
      <Link to={`/blog/${post.slug}`} className="post-body">
        <h3>{post.title}</h3>
        {post.excerpt && <p>{post.excerpt}</p>}
        <span className="inline-flex items-center gap-1 text-primary text-xs font-extrabold mt-4">
          Lire l'histoire
          <ArrowUpRight size={14} />
        </span>
      </Link>
      <Link to={`/blog/${post.slug}`} tabIndex={-1} aria-hidden="true">
        <img
          className="post-cover"
          src={post.cover_url ? mediaUrl(post.cover_url) : cinema.url}
          alt=""
          loading="lazy"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = cinema.url;
          }}
        />
      </Link>
      <div className="post-footer">
        <span className="text-muted-foreground">Une histoire signée Magi.</span>
        <button onClick={() => void share()}>
          <Share2 size={14} />
          Partager
        </button>
      </div>
    </article>
  );
}
export default BlogCard;
