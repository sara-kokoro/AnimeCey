import { createFileRoute } from "@tanstack/react-router";
import Blog from "@/pages/Blog";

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
      { property: "og:title", content: "Blog Magi-Stream" },
      { property: "og:url", content: `${SITE}/blog` },
    ],
    links: [{ rel: "canonical", href: `${SITE}/blog` }],
  }),
  component: Blog,
});
