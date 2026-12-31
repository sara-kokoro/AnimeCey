/**
 * Construit l'application Android embarquée (src/mobile) dans app/www : interface, images, mascottes, intro et polices.
 *   npm run build:app
 * Les écrans communs avec le site sont réutilisés ; seules quelques pièces sont remplacées ici.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/** Images hébergées par Lovable (« /__l5e/… ») : inaccessibles dans l'APK, remplacées par l'icône embarquée. */
const localAssets = (): Plugin => ({
  name: "magi-local-assets",
  enforce: "pre",
  load(id) {
    if (!id.endsWith(".asset.json")) return null;
    const file = id.replace(/\.asset\.json$/, "");
    const url = existsSync(file) ? `data:image/jpeg;base64,${readFileSync(file).toString("base64")}` : "/icon-512.png";
    return JSON.stringify({ url });
  },
});

/** Photos de profil : tout ce qui se trouve dans public/img/anime, cartoon et film. Ajoute une image, elle apparaît dans l'app. */
const avatarFiles = ["anime", "cartoon", "film"].flatMap((dir) => {
  const path = here(`./public/img/${dir}`);
  return existsSync(path) ? readdirSync(path).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort().map((f) => `${dir}/${f}`) : [];
});

export default defineConfig({
  define: { "import.meta.env.VITE_API_URL": JSON.stringify(process.env.VITE_API_URL?.trim() || "https://legal-marilin-vianney-001f1b1c.koyeb.app/api"), __MAGI_AVATARS__: JSON.stringify(avatarFiles) },
  root: here("./mobile"),
  publicDir: here("./public"),
  envDir: here("."),
  base: "/",
  plugins: [localAssets(), react(), tailwindcss()],
  css: { postcss: { plugins: [] } },
  resolve: {
    alias: [
      { find: "@/lib/entitlements", replacement: here("./src/mobile/lib/entitlements.ts") },
      { find: "@/components/player/ServCeyPlayer", replacement: here("./src/mobile/player/ServCeyPlayer.tsx") },
      { find: "@/stores/downloads", replacement: here("./src/mobile/stores/downloads.ts") },
      { find: "@/components/layout/Navbar", replacement: here("./src/mobile/AppBar.tsx") },
      { find: "@/components/layout/Footer", replacement: here("./src/mobile/shims/Footer.tsx") },
      { find: "@/lib/previewHost", replacement: here("./src/mobile/shims/previewHost.ts") },
      { find: "@", replacement: here("./src") },
    ],
  },
  server: { fs: { allow: [here(".")] } },
  build: { outDir: here("./app/www"), emptyOutDir: true, target: "chrome90", chunkSizeWarningLimit: 1500 },
});
