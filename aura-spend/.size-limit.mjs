import { readFileSync, mkdirSync, copyFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";

/**
 * S01-T07 — CI-enforced performance budgets (PRD §8.1 / TECH §18, I22).
 *
 * Entry 1 measures the EXACT initial-JS graph for "/" (root layout +
 * shell layout + page; script payloads only — stylesheets and the
 * nomodule-only polyfill bundle excluded).
 *
 * Entries 2–4 measure each route's INCREMENTAL graph: chunks present in
 * that route's manifest entry beyond the calendar-shell baseline. When a
 * placeholder route owns no unique chunks yet, its route-scoped page chunk
 * is measured instead, so a real file set is always enforced.
 *
 * size-limit treats `path` entries as globs, and our real chunk paths
 * contain extglob characters (`(shell)`, `[month]`) — so every measured
 * file is copied into a flat staging dir and referenced by literal name.
 */
const appManifest = JSON.parse(readFileSync(".next/app-build-manifest.json", "utf8"));
const baseManifest = JSON.parse(readFileSync(".next/build-manifest.json", "utf8"));

const STAGING = ".size-limit-work";
rmSync(STAGING, { recursive: true, force: true });
mkdirSync(STAGING, { recursive: true });

const EXPECTED_ROUTES = [
  "/(shell)/page",
  "/(shell)/reports/page",
  "/(shell)/ledger/page",
  "/print/report/page",
];

if (
  !appManifest.pages ||
  typeof appManifest.pages !== "object" ||
  Object.keys(appManifest.pages).length === 0
) {
  throw new Error(
    "size-limit: refusing to measure — app-build-manifest pages is missing or empty. " +
      "The .next output looks truncated (exit-0 builds with incomplete manifests have been observed). " +
      "Rebuild from clean: delete .next and .size-limit-work, then re-run next build."
  );
}

for (const route of EXPECTED_ROUTES) {
  if (appManifest.pages[route] == null) {
    throw new Error(
      `size-limit: refusing to measure — expected route entry ${JSON.stringify(route)} is absent from app-build-manifest pages. ` +
        "The .next output looks truncated or stale. " +
        "Rebuild from clean: delete .next and .size-limit-work, then re-run next build."
    );
  }
}

for (const route of EXPECTED_ROUTES) {
  for (const file of appManifest.pages[route] ?? []) {
    if (!existsSync(join(".next", file))) {
      throw new Error(
        `size-limit: refusing to measure — file ${JSON.stringify(file)} listed under route ${JSON.stringify(route)} does not exist under .next/. ` +
          "The .next output looks truncated or stale. " +
          "Rebuild from clean: delete .next and .size-limit-work, then re-run next build."
      );
    }
  }
}

function stage(file) {
  const cleanName = file.replace(/[^a-zA-Z0-9.-]/g, "_");
  const source = join(".next", file);
  const target = join(STAGING, cleanName);
  try {
    copyFileSync(source, target);
  } catch {}
  return target.replaceAll("\\", "/");
}
function initialFilesForCalendarRoute() {
  const polyfills = new Set(baseManifest.polyfillFiles);
  const files = new Set(appManifest.pages["/(shell)/page"] ?? []);
  return [...files].filter((file) => file.endsWith(".js") && !polyfills.has(file));
}

function incrementalFiles(route) {
  const shellSet = new Set(appManifest.pages["/(shell)/page"] ?? []);
  const own = [...new Set(appManifest.pages[route] ?? [])];
  const unique = own.filter((file) => !shellSet.has(file) && file.endsWith(".js"));
  const selected =
    unique.length > 0
      ? unique
      : own.filter((file) => file.includes("/app/") && file.endsWith(".js"));
  return selected;
}

function ownRouteChunk(route) {
  const own = [...new Set(appManifest.pages[route] ?? [])];
  return own.filter((file) => file.includes("/app/") && file.endsWith(".js"));
}

const config = [
  {
    name: "Calendar route · initial JS (gzip) — PRD §8.1 ≤ 180 KB",
    path: initialFilesForCalendarRoute().map(stage),
    limit: "180 KB",
    gzip: true,
  },
  {
    name: "Reports route · incremental JS (gzip) — PRD §8.1 ≤ 40 KB",
    path: incrementalFiles("/(shell)/reports/page").map(stage),
    limit: "40 KB",
    gzip: true,
  },
  {
    name: "Ledger route · incremental JS (gzip) — PRD §8.1 ≤ 55 KB",
    path: incrementalFiles("/(shell)/ledger/page").map(stage),
    limit: "55 KB",
    gzip: true,
  },
  {
    name: "Export/print modules · incremental JS (gzip) — PRD §8.1 ≤ 20 KB",
    path: ownRouteChunk("/print/report/page").map(stage),
    limit: "20 KB",
    gzip: true,
  },
];

export default config;
