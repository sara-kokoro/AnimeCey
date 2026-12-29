import { createFileRoute } from "@tanstack/react-router";
import BlogPost from "@/components/screens/BlogPost";

const SITE = "https://www.magi-stream.online";
const API_BASE = import.meta.env.VITE_API_URL ?? "https://legal-marilin-vianney-001f1b1c.koyeb.app/api";

const API_ORIGIN = API_BASE.replace(/\/api\/?$/, "");
const absolute = (u: string | null) => (u && u.startsWith("/api/blog/media/") ? `${API_ORIGIN}${u}` : u);

interface PostHead {
  slug: string;
  title: string;
  excerpt: string;
  cover_url: string | null;
  author: string;
  published_at: string | null;
  updated_at: string | null;
}

export const Route = createFileRoute("/blog/$slug")({
  // "data-only" : le serveur récupère l'article pour écrire le <head> (titre, description, image, données structurées),
  // visibles par Google dès le HTML ; la page elle-même reste affichée côté navigateur.
  ssr: "data-only",
  loader: async ({ params }): Promise<PostHead | null> => {
    try {
      const res = await fetch(`${API_BASE}/blog/${encodeURIComponent(params.slug)}`, { signal: AbortSignal.timeout(8000) });
      return res.ok ? ((await res.json()) as PostHead) : null;
    } catch {
      return null;
    }
  },
  head: ({ loaderData, params }) => {
    const p = loaderData;
    if (!p) return { meta: [{ title: "Article | Blog Magi-Stream" }, { name: "robots", content: "noindex" }] };
    const url = `${SITE}/blog/${params.slug}`;
    const cover = absolute(p.cover_url);
    const title = `${p.title} | Blog Magi-Stream`;
    const description = p.excerpt || p.title;
    const ld = {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: p.title,
      description,
      author: { "@type": "Organization", name: p.author },
      publisher: { "@type": "Organization", name: "Magi-Stream" },
      datePublished: p.published_at ?? undefined,
      dateModified: p.updated_at ?? p.published_at ?? undefined,
      mainEntityOfPage: url,
      ...(cover ? { image: cover } : {}),
    };
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { property: "og:url", content: url },
        ...(cover ? [{ property: "og:image", content: cover }] : []),
        { name: "twitter:card", content: "summary_large_image" },
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [{ type: "application/ld+json", children: JSON.stringify(ld) }],
    };
  },
  component: BlogPost,
});
