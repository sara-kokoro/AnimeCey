import { createFileRoute } from "@tanstack/react-router";
import Page from "@/components/screens/admin/AdminBlog";

export const Route = createFileRoute("/admin/blog")({
  ssr: false,
  head: () => ({ meta: [{ title: "Admin Blog | Magi-Stream" }, { name: "robots", content: "noindex" }] }),
  component: Page,
});
