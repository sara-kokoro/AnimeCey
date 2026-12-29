import { createFileRoute } from "@tanstack/react-router";
import Settings from "@/components/screens/Settings";
export const Route = createFileRoute("/parametres")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Paramètres — Ton espace | Magi-Stream" },
      {
        name: "description",
        content:
          "Profil, watchlist, recommandations et épisodes en cours : ton espace Magi-Stream.",
      },
      { property: "og:title", content: "Ton espace Magi-Stream" },
      { property: "og:description", content: "Tes envies, tes découvertes, ton prochain épisode." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Settings,
});
