import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
  tanstackStart: { server: { entry: "server" } },
  vite: {
    plugins: [
      VitePWA({
        outDir: "dist/client",
        registerType: "autoUpdate",
        injectRegister: null,
        devOptions: { enabled: false },
        filename: "sw.js",
        manifest: false,
        workbox: {
          importScripts: ["/push-sw.js", "/monetag-sw.js"],
          navigateFallback: null,
          runtimeCaching: [
            {
              urlPattern: ({ request, url }) =>
                request.mode === "navigate" && !/^\/(~oauth|api)(\/|$)/.test(url.pathname),
              handler: "NetworkFirst",
              options: { networkTimeoutSeconds: 5 },
            },
            {
              urlPattern: ({ url }) =>
                url.origin === self.location.origin &&
                /\/assets\/.+\.[a-z0-9]{8,}\./i.test(url.pathname),
              handler: "CacheFirst",
              options: {
                cacheName: "magi-assets",
                expiration: { maxEntries: 200, maxAgeSeconds: 30 * 86400 },
              },
            },
          ],
        },
      }),
    ],
  },
});
