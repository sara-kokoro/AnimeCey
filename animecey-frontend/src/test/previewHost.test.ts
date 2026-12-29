import { describe, it, expect } from "vitest";
import { isPreviewHost, isPublicReadPath } from "@/lib/previewHost";
describe("Preview public catalogue", () => {
  it.each([
    "localhost",
    "id-preview--abc.lovable.app",
    "id-preview-6--abc.lovable.app",
    "id-preview-a3f--abc.lovable.app",
    "project--abc-dev.lovable.app",
    "live--9e954a68-9b3f-4ff1-9b03-66741a672b41.team.lovable.app",
  ])("recognizes %s", (host) => expect(isPreviewHost(host)).toBe(true));
  it.each([
    "magi-stream.online",
    "magi.lovable.app",
    "project--abc.lovable.app",
    "preview--abc.evil.example",
  ])("leaves production %s unchanged", (host) => expect(isPreviewHost(host)).toBe(false));
  it.each([
    "/users/favorites",
    "/admin/blog",
    "/auth",
    "//evil.example",
    "/blog/../../admin",
    "/animes?target=evil",
  ])("does not expose %s", (path) => expect(isPublicReadPath(path)).toBe(false));
  it.each(["/animes", "/animes/top-week", "/blog", "/blog/my-story", "/ads"])(
    "allows public read %s",
    (path) => expect(isPublicReadPath(path)).toBe(true),
  );
});
