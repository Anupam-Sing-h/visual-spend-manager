import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    css: false,
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      // I23 hard gates (100% branches on money/allocation/leafShortcuts)
      // activate with Sprint 02 when those modules land.
      include: [
        "src/utils/**",
        "src/lib/**",
        "src/stores/**",
        "src/hooks/**",
        "src/components/**",
        "src/services/storage/**",
      ],
    },
  },
});
