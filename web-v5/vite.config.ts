import { defineConfig, type Plugin, type ResolvedConfig } from "vite";
import react from "@vitejs/plugin-react";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const OFFLINE_CACHE_PREFIX = "shushu-v5-offline-";
const CORE_STATIC_DATA_FILES = [
  "classics/classics_db.json",
  "skills/knowledge_index.json",
  "books/catalog.json",
];

function shushuOfflineManifestPlugin(): Plugin {
  let resolvedConfig: ResolvedConfig | null = null;

  return {
    name: "shushu-v5-offline-manifest",
    apply: "build",
    configResolved(config) {
      resolvedConfig = config;
    },
    closeBundle() {
      if (!resolvedConfig) return;
      const outDir = path.resolve(resolvedConfig.root, resolvedConfig.build.outDir);
      const indexHtmlPath = path.join(outDir, "index.html");
      const swDistPath = path.join(outDir, "sw.js");
      const assetsDir = path.join(outDir, "assets");

      if (!fs.existsSync(indexHtmlPath)) {
        throw new Error(`[shushu-offline] Missing built index.html at ${indexHtmlPath}`);
      }
      if (!fs.existsSync(swDistPath)) {
        throw new Error(`[shushu-offline] Missing built sw.js at ${swDistPath}`);
      }
      if (!fs.existsSync(assetsDir)) {
        throw new Error(`[shushu-offline] Missing built assets directory at ${assetsDir}`);
      }

      const assetFiles = fs
        .readdirSync(assetsDir)
        .filter((name) => /\.(js|mjs|css)$/i.test(name))
        .sort();

      if (assetFiles.length === 0) {
        throw new Error("[shushu-offline] No JS/CSS assets found in dist/assets");
      }

      for (const rel of CORE_STATIC_DATA_FILES) {
        const full = path.join(outDir, rel);
        if (!fs.existsSync(full)) {
          throw new Error(`[shushu-offline] Missing core offline data file: ${rel}`);
        }
      }

      const booksDir = path.join(outDir, "books");
      const bookJsonFiles = fs.existsSync(booksDir)
        ? fs
            .readdirSync(booksDir)
            .filter((name) => /\.json$/i.test(name) && name !== "catalog.json")
            .sort()
            .map((name) => `books/${name}`)
        : [];

      const tarotDir = path.join(outDir, "tarot");
      const tarotImageFiles = fs.existsSync(tarotDir)
        ? fs
            .readdirSync(tarotDir)
            .filter((name) => /\.(webp|png|jpg|jpeg)$/i.test(name))
            .sort()
            .map((name) => `tarot/${name}`)
        : [];

      const filesToHash = [
        "index.html",
        ...assetFiles.map((f) => `assets/${f}`),
        ...CORE_STATIC_DATA_FILES,
        ...bookJsonFiles,
        ...tarotImageFiles,
      ];

      const hasher = crypto.createHash("sha256");
      for (const rel of filesToHash) {
        const buf = fs.readFileSync(path.join(outDir, rel));
        hasher.update(rel);
        hasher.update("\0");
        hasher.update(buf);
        hasher.update("\0");
      }

      const version = `v5-${hasher.digest("hex").slice(0, 12)}`;
      const cacheName = `${OFFLINE_CACHE_PREFIX}${version}`;
      const coreUrls = [
        "./",
        "./index.html",
        ...assetFiles.map((f) => `./assets/${f}`),
        ...CORE_STATIC_DATA_FILES.map((f) => `./${f}`),
        ...bookJsonFiles.map((f) => `./${f}`),
        ...tarotImageFiles.map((f) => `./${f}`),
        "./offline-manifest.json",
      ];

      const manifest = {
        schemaVersion: 1,
        version,
        cachePrefix: OFFLINE_CACHE_PREFIX,
        cacheName,
        coreUrls,
      };

      fs.writeFileSync(
        path.join(outDir, "offline-manifest.json"),
        `${JSON.stringify(manifest, null, 2)}\n`,
        "utf-8"
      );

      const swRaw = fs.readFileSync(swDistPath, "utf-8");
      const versionPlaceholder = "__SHUSHU_V5_SW_VERSION__";
      const manifestPlaceholder = "/*__SHUSHU_V5_PRECACHE_MANIFEST__*/ null";
      if (!swRaw.includes(versionPlaceholder) || !swRaw.includes(manifestPlaceholder)) {
        throw new Error(
          "[shushu-offline] dist/sw.js is missing required build injection placeholders"
        );
      }

      const swInjected = swRaw
        .replace(versionPlaceholder, version)
        .replace(manifestPlaceholder, JSON.stringify(coreUrls, null, 2));

      fs.writeFileSync(swDistPath, swInjected, "utf-8");
    },
  };
}

export default defineConfig({
  plugins: [react(), shushuOfflineManifestPlugin()],
  base: "./",
  server: {
    host: "0.0.0.0",
    port: 5175,
  },
  preview: {
    host: "0.0.0.0",
    port: 4175,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "react-vendor": ["react", "react-dom"],
          "calendar-vendor": ["lunar-javascript", "iztro"],
          "ui-icons": ["lucide-react"],
        },
      },
    },
  },
});
