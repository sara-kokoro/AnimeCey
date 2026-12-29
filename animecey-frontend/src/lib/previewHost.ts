/** Selects preview-only presentation behaviour, never user authorization. */
export function isPreviewHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host === "127.0.0.1") return true;
  if (
    host === "lovableproject.com" ||
    host.endsWith(".lovableproject.com") ||
    host === "lovableproject-dev.com" ||
    host.endsWith(".lovableproject-dev.com")
  )
    return true;
  const suffix = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"].find((s) => host.endsWith(s));
  if (!suffix) return false;
  const labels = host.slice(0, -suffix.length).split(".");
  const first = labels[0] ?? "";
  return (
    /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(first) ||
    /^project--.+-dev$/.test(first) ||
    (labels.length === 2 && /^live--[0-9a-f-]{36}(?:-thr[_-][a-z0-9]+)?$/.test(first))
  );
}
export function isPublicReadPath(path: string): boolean {
  return /^\/(?:animes(?:\/[a-z0-9-]+)*|blog(?:\/[a-z0-9-]+)*|episodes(?:\/[0-9]+)?|ads)$/.test(
    path,
  );
}
