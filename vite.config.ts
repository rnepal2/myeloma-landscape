import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "preview-prerendered-pages",
      configurePreviewServer(server) {
        // Resolve clean page URLs before Vite applies its root SPA fallback.
        server.middlewares.use((req, _res, next) => {
          if ("url" in req && typeof req.url === "string") {
            req.url = req.url.replace(
              /^\/(pipeline|trials|evidence|regulatory|methodology)(?=\?|$)/,
              "/$1/index.html",
            );
          }
          next();
        });
      },
    },
  ],
  build: {
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          charts: ["recharts"],
          icons: ["lucide-react"],
        },
      },
    },
  },
});
