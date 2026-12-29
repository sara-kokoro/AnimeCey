import { createFileRoute } from "@tanstack/react-router";
import { isPreviewHost, isPublicReadPath } from "@/lib/previewHost";
export const Route = createFileRoute("/api/public-data/$")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const incoming = new URL(request.url);
        const path = `/${params._splat ?? ""}`;
        if (!isPreviewHost(incoming.hostname) || !isPublicReadPath(path))
          return new Response("Not found", { status: 404 });
        const base =
          import.meta.env.VITE_API_URL ?? "https://legal-marilin-vianney-001f1b1c.koyeb.app/api";
        const target = new URL(`${base.replace(/\/$/, "")}${path}`);
        for (const key of [
          "page",
          "limit",
          "sort",
          "type",
          "status",
          "genre",
          "language",
          "year",
          "q",
          "category",
          "slot",
          "anime_id",
          "season",
        ]) {
          const value = incoming.searchParams.get(key);
          if (value !== null) target.searchParams.set(key, value);
        }
        try {
          // Public catalogue only. Never forward visitor credentials, cookies, headers or redirects.
          const response = await fetch(target, {
            redirect: "error",
            signal: AbortSignal.timeout(20000),
          });
          return new Response(response.body, {
            status: response.status,
            headers: {
              "Content-Type": response.headers.get("Content-Type") ?? "application/json",
              "Cache-Control": "no-store",
              "X-Content-Type-Options": "nosniff",
            },
          });
        } catch {
          return Response.json(
            { detail: "Public catalogue temporarily unavailable" },
            { status: 502 },
          );
        }
      },
    },
  },
});
