import { defineConfig } from "vitest/config";
import { packedJsonRaw } from "./vite.plugins";

export default defineConfig({
  plugins: [packedJsonRaw()],
  test: { environment: "node", include: ["test/**/*.test.ts"] },
});
