import { createFileRoute } from "@tanstack/react-router";
import Contact from "@/pages/Contact";

export const Route = createFileRoute("/contact")({
  ssr: "data-only",
  head: () => ({
    meta: [{ title: "Contact | Magi-Stream" }],
    links: [{ rel: "canonical", href: "https://www.magi-stream.online/contact" }],
  }),
  component: Contact,
});
