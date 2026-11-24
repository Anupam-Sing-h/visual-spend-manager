import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

/**
 * Issue #24 audit harness. Kept out of the default e2e selection until the
 * findings are triaged and the fixes land; run with `npm run e2e:a11y`.
 */
export default defineConfig({
  ...base,
  testIgnore: [],
  testMatch: ["a11y-*.spec.ts"],
  globalSetup: "./e2e/a11y-global-setup.ts",
  retries: 0,
});
