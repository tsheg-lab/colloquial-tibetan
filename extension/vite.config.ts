import { resolve } from "node:path";
import { defineConfig } from "vite";
import { packedJsonRaw } from "./vite.plugins";

// Builds the toolbar popup (a normal extension page) and copies public/ (manifest, icons) to dist/.
// The content script is built separately by vite.content.config.ts, because it must be one classic
// script (IIFE) and Vite cannot mix an IIFE and an HTML page in one build.
export default defineConfig({
  plugins: [packedJsonRaw()],
  base: "./",
  publicDir: "public",
  build: {
    target: "chrome111",
    outDir: "dist",
    emptyOutDir: true,
    modulePreload: false,
    rollupOptions: { input: { popup: resolve(__dirname, "popup.html") } },
  },
});
