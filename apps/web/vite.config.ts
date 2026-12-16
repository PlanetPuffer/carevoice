import { copyFileSync, createReadStream, existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

const DEMO_AUDIO = fileURLToPath(new URL("../api/src/main/resources/demo/audio", import.meta.url));

/**
 * The GitHub Pages preview: plays the API's demo recordings, and answers unknown paths with the app so
 * deep links survive a reload (Pages serves 404.html for any path it has no file for).
 */
function pagesPreview(): Plugin {
  return {
    name: "carevoice-pages-preview",
    configureServer(server) {
      server.middlewares.use(`${server.config.base}demo-audio`, (req, res, next) => {
        const file = join(DEMO_AUDIO, basename(req.url ?? ""));
        if (!existsSync(file)) return next();
        res.setHeader("Content-Type", "audio/mpeg");
        createReadStream(file).pipe(res);
      });
    },
    generateBundle() {
      for (const name of readdirSync(DEMO_AUDIO).filter((file) => file.endsWith(".mp3"))) {
        this.emitFile({ type: "asset", fileName: `demo-audio/${name}`, source: readFileSync(join(DEMO_AUDIO, name)) });
      }
    },
    writeBundle({ dir }) {
      if (dir) copyFileSync(join(dir, "index.html"), join(dir, "404.html"));
    },
  };
}

export default defineConfig(({ mode }) => {
  const pages = mode === "pages";
  return {
    base: pages ? "/carevoice/" : "/",
    plugins: [react(), ...(pages ? [pagesPreview()] : [])],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    build: {
      outDir: pages ? "dist-pages" : "dist",
    },
    server: {
      port: 5173,
      proxy: {
        "/api": process.env.API_URL ?? "http://localhost:8080",
      },
    },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./src/test/setup.ts"],
      css: false,
    },
  };
});
