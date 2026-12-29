import { createFileRoute } from "@tanstack/react-router";
import Legal from "@/components/screens/Legal";

export const Route = createFileRoute("/legal")({
  ssr: "data-only",
  head: () => ({
    meta: [{ title: "Mentions légales | Magi-Stream" }],
    links: [{ rel: "canonical", href: "https://www.magi-stream.online/legal" }],
  }),
  component: Legal,
});
