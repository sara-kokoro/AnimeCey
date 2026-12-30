import { createFileRoute } from "@tanstack/react-router";

const SITE = "https://www.magi-stream.online";
const API_BASE = import.meta.env.VITE_API_URL ?? "https://legal-marilin-vianney-001f1b1c.koyeb.app/api";

// Pages publiques fixes (les fiches animé sont ajoutées depuis l'API).
const STATIC_PAGES: { path: string; priority: string; changefreq: string }[] = [
  { path: "/", priority: "1.0", changefreq: "daily" },
  { path: "/catalogue", priority: "0.9", changefreq: "daily" },
  { path: "/series", priority: "0.8", changefreq: "daily" },
  { path: "/films", priority: "0.8", changefreq: "daily" },
  { path: "/films-japanime", priority: "0.7", changefreq: "daily" },
  { path: "/calendrier", priority: "0.7", changefreq: "daily" },
  { path: "/genres", priority: "0.6", changefreq: "weekly" },
  { path: "/don", priority: "0.4", changefreq: "monthly" },
  { path: "/donate", priority: "0.5", changefreq: "monthly" },
  { path: "/pub", priority: "0.4", changefreq: "monthly" },
  { path: "/blog", priority: "0.7", changefreq: "daily" },
  { path: "/legal", priority: "0.2", changefreq: "yearly" },
  { path: "/contact", priority: "0.3", changefreq: "yearly" },
];

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        let entries: { id: number; updated_at: string | null }[] = [];
        try {
          const res = await fetch(`${API_BASE}/animes/sitemap/entries`, { signal: AbortSignal.timeout(10_000) });
          if (res.ok) entries = await res.json();
        } catch {
          // API injoignable : on sert quand même les pages fixes.
        }

        let posts: { slug: string; updated_at: string | null }[] = [];
        try {
          const res = await fetch(`${API_BASE}/blog/sitemap/entries`, { signal: AbortSignal.timeout(10_000) });
          if (res.ok) posts = await res.json();
        } catch {
          // blog injoignable : les articles sont simplement absents du plan du site.
        }

        const urls = [
          ...STATIC_PAGES.map(
            (p) =>
              `  <url><loc>${SITE}${p.path}</loc><changefreq>${p.changefreq}</changefreq><priority>${p.priority}</priority></url>`,
          ),
          ...posts.map((p) => {
            const lastmod = p.updated_at ? `<lastmod>${esc(p.updated_at.slice(0, 10))}</lastmod>` : "";
            return `  <url><loc>${SITE}/blog/${esc(p.slug)}</loc>${lastmod}<changefreq>monthly</changefreq><priority>0.6</priority></url>`;
          }),
          ...entries.map((e) => {
            const lastmod = e.updated_at ? `<lastmod>${esc(e.updated_at.slice(0, 10))}</lastmod>` : "";
            return `  <url><loc>${SITE}/anime/${e.id}</loc>${lastmod}<changefreq>weekly</changefreq><priority>0.8</priority></url>`;
          }),
        ];

        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
        return new Response(xml, {
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "public, max-age=3600, s-maxage=3600",
          },
        });
      },
    },
  },
});
