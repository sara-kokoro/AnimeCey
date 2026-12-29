import { createFileRoute } from "@tanstack/react-router";
import Blog from "@/components/screens/Blog";

const SITE = "https://www.magi-stream.online";

export const Route = createFileRoute("/blog/")({
  ssr: "data-only",
  head: () => ({
    meta: [
      { title: "Blog Magi-Stream : actualités et guides sur les animés, films et séries" },
      {
        name: "description",
        content:
          "Guides, conseils et actualités sur les animés, les films et les séries : VF ou VOSTFR, genres, sorties de la saison. Le blog de Magi-Stream.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:title", content: "Blog Magi-Stream" },
      { property: "og:description", content: "Des histoires à regarder. Des histoires à partager. Animés, films, séries : on en parle ici." },
      { property: "og:url", content: `${SITE}/blog` },
    ],
    links: [{ rel: "canonical", href: `${SITE}/blog` }],
  }),
  component: Blog,
});
