import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export const cortexOriginPattern = /^https:\/\/nickpi\.[a-z0-9-]+\.ts\.net:8093$/;

export function devApiProxy(mode: string, origin: string | undefined) {
  if (mode === "test" || !origin || !cortexOriginPattern.test(origin)) return undefined;
  return {
    "/api": {
      target: origin,
      changeOrigin: true,
      secure: true,
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const proxy = devApiProxy(mode, env.VITE_CORTEX_ORIGIN);
  return {
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    server: {
      open: false,
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      ...(proxy ? { proxy } : {}),
    },
    plugins: [
      tanstackRouter({ target: "react", autoCodeSplitting: true }),
      react(),
      tailwindcss(),
      VitePWA({
        registerType: "prompt",
        injectRegister: false,
        manifest: {
          name: "CORTEX",
          short_name: "CORTEX",
          start_url: "/",
          scope: "/",
          display: "standalone",
          background_color: "#000000",
          theme_color: "#000000",
          icons: [192, 512].map((size) => ({
            src: `/icon-${size}.png`,
            type: "image/png",
            sizes: `${size}x${size}`,
            purpose: "any maskable",
          })),
        },
        workbox: {
          globPatterns: ["**/*.{js,css,html,woff2,svg,png,webp}"],
          navigateFallbackDenylist: [/^\/(?:api|_|assets)(?:\/|$)/, /\.[^/]+$/],
          cleanupOutdatedCaches: true,
        },
      }),
    ],
  };
});
