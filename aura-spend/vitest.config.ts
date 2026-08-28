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
    testTimeout: 20000,
    hookTimeout: 20000,
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      include: [
        "src/utils/**",
        "src/lib/**",
        "src/stores/**",
        "src/hooks/**",
        "src/components/**",
        "src/services/storage/**",
      ],
      thresholds: {
        // I23 — Financial Math Test Mandate (activated S02-T01, first commit):
        // 100% branches on money.ts / mathAllocation.ts / leafShortcuts.ts;
        // ≥95% branches on validation.ts; ≥90% on the Dexie storage engine
        // files. Legacy Sprint-01 scaffolding (StubRepository et al.) is
        // intentionally outside these gates and retires with the Dexie swap.
        // Glob keys that have not landed yet simply match no files.
        "src/utils/money.ts": {
          branches: 100,
          functions: 100,
          lines: 100,
          statements: 100,
        },
        "src/utils/mathAllocation.ts": {
          branches: 100,
          functions: 100,
          lines: 100,
          statements: 100,
        },
        "src/utils/leafShortcuts.ts": {
          branches: 100,
          functions: 100,
          lines: 100,
          statements: 100,
        },
        // S04-T01 — tree rollups are financial math (TECH §8.3)
        "src/utils/categoryTree.ts": {
          branches: 100,
          functions: 100,
          lines: 100,
          statements: 100,
        },
        // S04-T02 — band math feeds every budget surface (post-merge gate fix)
        "src/utils/budgetProgress.ts": {
          branches: 100,
          functions: 100,
          lines: 100,
          statements: 100,
        },
        // S04-T03/T07 — depth/cycle legality of every parent pick
        "src/utils/parentOptions.ts": {
          branches: 100,
          functions: 100,
          lines: 100,
          statements: 100,
        },
        "src/utils/validation.ts": { branches: 95 },
        "src/services/storage/DexieDatabase.ts": {
          branches: 90,
          functions: 90,
          lines: 90,
          statements: 90,
        },
        "src/services/storage/DexieRepository.ts": {
          branches: 90,
          functions: 90,
          lines: 90,
          statements: 90,
        },
        "src/services/storage/live.ts": {
          branches: 90,
          functions: 90,
          lines: 90,
          statements: 90,
        },
      },
    },
  },
});
