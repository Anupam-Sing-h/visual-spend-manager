import { readFileSync, mkdirSync, copyFileSync, rmSync } from "node:fs";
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

function stage(file, index) {
  const source = join(".next", file);
  const target = join(STAGING, `f${index}-${file.split("/").pop()}`);
  copyFileSync(source, target);
  return target.replaceAll("\\", "/");
}

function initialFilesForCalendarRoute() {
  const polyfills = new Set(baseManifest.polyfillFiles);
  const files = new Set(appManifest.pages["/(shell)/page"] ?? []);
  return [...files]
    .filter((file) => file.endsWith(".js") && !polyfills.has(file));
}

/** Chunks this route loads beyond the calendar-shell baseline. */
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

let cursor = 0;
const staged = (files) => files.map((file) => stage(file, cursor++));

const config = [
  {
    name: "Calendar route · initial JS (gzip) — PRD §8.1 ≤ 180 KB",
    path: staged(initialFilesForCalendarRoute()),
    limit: "180 KB",
    gzip: true,
  },
  {
    name: "Reports route · incremental JS (gzip) — PRD §8.1 ≤ 40 KB",
    path: staged(incrementalFiles("/(shell)/reports/page")),
    limit: "40 KB",
    gzip: true,
  },
  {
    name: "Ledger route · incremental JS (gzip) — PRD §8.1 ≤ 55 KB",
    path: staged(incrementalFiles("/(shell)/ledger/page")),
    limit: "55 KB",
    gzip: true,
  },
  {
    name: "Export/print modules · incremental JS (gzip) — PRD §8.1 ≤ 20 KB",
    path: staged(ownRouteChunk("/print/report/page")),
    limit: "20 KB",
    gzip: true,
  },
];

export default config;
