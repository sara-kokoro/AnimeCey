import { createFileRoute } from "@tanstack/react-router";
import Genres from "@/components/screens/Genres";

export const Route = createFileRoute("/genres")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Animés, films et séries par genre en streaming | Magi-Stream" },
      { name: "description", content: "Explore les animés, films et séries par genre en streaming gratuit VF et VOSTFR sur Magi-Stream." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:title", content: "Animés, films et séries par genre en streaming | Magi-Stream" },
      { property: "og:description", content: "Explore les animés, films et séries par genre en streaming gratuit VF et VOSTFR sur Magi-Stream." },
    ],
  }),
  component: Genres,
});
