/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// GitHub Pages serves the site at /little-steps/. Relative base keeps local preview at the server root.
const base = process.env.GITHUB_ACTIONS ? "/little-steps/" : "./";

export default defineConfig(({ mode }) => ({
  base,
  plugins: [
    react(),
    mode === "test"
      ? null
      : VitePWA({
          registerType: "autoUpdate",
          includeAssets: ["favicon.svg", "icons/*.png", "art/openmoji/*.svg", "art/battle/*.png", "art/bosses/*.jpg", "art/bosses/*.png", "art/map/*.jpg", "art/maps/*.jpg", "art/profile/*.png", "art/profile/*.jpg", "art/profile/*.webp", "cinematics/*.jpg", "AUDIO-CREDITS.md", "assets/atlases/hero-atlas-v2.png", "assets/atlases/hero-atlas-v2.json", "assets/atlases/gear-atlas.png", "assets/atlases/gear-atlas.json", "assets/audio/sfx/*.ogg", "assets/audio/sfx/*.mp3"],
          manifest: {
            name: "Little Steps",
            short_name: "Little Steps",
            description: "Kindergarten math and reading that stays on this device.",
            theme_color: "#FF8A34",
            background_color: "#FFF4E5",
            display: "standalone",
            start_url: base,
            scope: base,
            icons: [
              { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
              { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
              { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
            ],
          },
          workbox: {
            globPatterns: ["**/*.{js,css,html,svg,png,jpg,jpeg,webp,json,mp3,ogg,txt,woff2}"],
            globIgnores: [
              "**/cinematics/**/*.mp4",
              "**/*.mp4",
              "**/assets/atlases/skel-atlas-v2.png",
              "**/assets/atlases/wraith-atlas-v2.png",
              "**/assets/atlases/troll-atlas-v2.png",
              "**/assets/bg/**",
              "**/assets/audio/music/**",
            ],
            navigateFallback: "index.html",
            maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
            runtimeCaching: [
              {
                urlPattern: /\/cinematics\/[^/]+\.mp4$/i,
                handler: "CacheFirst",
                options: {
                  cacheName: "little-steps-cinematics",
                  cacheableResponse: { statuses: [0, 200] },
                  rangeRequests: true,
                },
              },
              {
                urlPattern: /\/assets\/(?:atlases\/(?:skel|wraith|troll)-atlas-v2\.(?:png|json)|bg\/.+|audio\/music\/.+)$/i,
                handler: "CacheFirst",
                options: {
                  cacheName: "little-steps-battle-runtime",
                  cacheableResponse: { statuses: [0, 200] },
                  expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 365 },
                },
              },
            ],
          },
        }),
  ].filter(Boolean),
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
}));
