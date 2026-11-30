import { resolve } from "node:path";
import { defineConfig } from "vite";
import { packedJsonRaw } from "./vite.plugins";

// The content script: one self-contained classic script (IIFE, no imports), added to dist/.
export default defineConfig({
  plugins: [packedJsonRaw()],
  publicDir: false,
  build: {
    target: "chrome111",
    outDir: "dist",
    emptyOutDir: false,
    copyPublicDir: false,
    lib: {
      entry: resolve(__dirname, "src/content.ts"),
      formats: ["iife"],
      name: "ColloquialTibetanContent",
      fileName: () => "content.js",
    },
  },
});
