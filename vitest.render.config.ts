import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

/** Renderer tests: need Playwright Chromium (`pnpm exec playwright install chromium`). */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    include: ["tests/render/**/*.test.ts"],
    environment: "node",
    testTimeout: 60_000,
    hookTimeout: 240_000,
    fileParallelism: false,
  },
});
