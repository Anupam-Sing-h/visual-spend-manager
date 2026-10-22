import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { gzipSync } from "node:zlib";

const ROOT = "/layout";
const SHELL = "/(shell)/layout";
const CALENDAR = "/(shell)/page";
const ROUTES = [
  { key: "calendar", entry: CALENDAR, ancestors: [ROOT, SHELL], html: "index.html", limit: "215 KB", name: "Calendar route · initial JS (gzip) — PRD §8.1 ≤ 215 KB" },
  { key: "reports", entry: "/(shell)/reports/page", ancestors: [ROOT, SHELL], html: "reports.html", limit: "40 KB", name: "Reports route · incremental JS (gzip) — PRD §8.1 ≤ 40 KB" },
  { key: "ledger", entry: "/(shell)/ledger/page", ancestors: [ROOT, SHELL], html: "ledger.html", limit: "55 KB", name: "Ledger route · incremental JS (gzip) — PRD §8.1 ≤ 55 KB" },
  { key: "print", entry: "/print/report/page", ancestors: [ROOT], html: "print/report.html", limit: "20 KB", name: "Export/print modules · app-chunk JS (gzip) — PRD §8.1 ≤ 20 KB" },
];

function fail(message) {
  throw new Error(`size-limit: refusing to measure — ${message}`);
}

function chunkPath(file) {
  if (typeof file !== "string" || !file.startsWith("static/") || file.includes("\\") || file.split("/").includes("..") || /[?#]/.test(file)) {
    fail(`invalid chunk path ${JSON.stringify(file)}`);
  }
  return file;
}

export function initialHtmlScripts(html) {
  if (typeof html !== "string") fail("exported HTML is missing");
  const files = new Set();
  for (const script of html.matchAll(/<script\b([^>]*)>/gi)) {
    const attributes = new Map();
    for (const match of script[1].matchAll(/(?:^|\s)([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
      attributes.set(match[1].toLowerCase(), match[2] ?? match[3] ?? match[4] ?? "");
    }
    if (!attributes.has("src") || attributes.has("nomodule")) continue;
    const source = attributes.get("src");
    if (!source.startsWith("/_next/")) fail(`unexpected initial script ${JSON.stringify(source)}`);
    const file = chunkPath(decodeURIComponent(source.slice("/_next/".length)));
    if (!file.endsWith(".js")) fail(`initial script is not JavaScript: ${file}`);
    files.add(file);
  }
  if (files.size === 0) fail("exported HTML has no modern initial scripts");
  return [...files].sort();
}

export function selectSizeGraphs({ appManifest, baseManifest, htmlByRoute }) {
  const pages = appManifest?.pages;
  if (!pages || typeof pages !== "object" || Array.isArray(pages) || Object.keys(pages).length < 14) {
    fail("app-build-manifest must contain at least 14 page entries; rebuild from clean");
  }
  if (!Array.isArray(baseManifest?.polyfillFiles)) fail("build-manifest polyfillFiles is invalid");
  const polyfills = new Set(baseManifest.polyfillFiles.map(chunkPath));
  const entryFiles = (entry) => {
    const files = pages[entry];
    if (!Array.isArray(files) || files.length === 0) fail(`missing or empty manifest entry ${entry}`);
    const selected = files.map(chunkPath).filter((file) => file.endsWith(".js") && !polyfills.has(file));
    if (selected.length === 0) fail(`manifest entry ${entry} has no modern JavaScript`);
    return [...new Set(selected)].sort();
  };
  const calendar = new Set([ROOT, SHELL, CALENDAR].flatMap(entryFiles));
  const legacyCalendar = new Set(entryFiles(CALENDAR));
  return ROUTES.map((route) => {
    const entries = [...route.ancestors, route.entry];
    const initialFiles = [...new Set(entries.flatMap(entryFiles))].sort();
    const htmlFiles = initialHtmlScripts(htmlByRoute?.[route.key]);
    const missing = initialFiles.filter((file) => !htmlFiles.includes(file));
    const unexpected = htmlFiles.filter((file) => !initialFiles.includes(file));
    if (missing.length || unexpected.length) {
      fail(`${route.key} manifest/HTML scripts disagree: missing in HTML ${JSON.stringify(missing)}; unexpected in HTML ${JSON.stringify(unexpected)}`);
    }
    const own = entryFiles(route.entry);
    const appChunks = own.filter((file) => file.includes("/app/"));
    const files = route.key === "calendar" ? initialFiles : route.key === "print" ? appChunks : initialFiles.filter((file) => !calendar.has(file));
    if (files.length === 0) fail(`${route.key} has no measurable chunks; refusing a missing-file pass`);
    const legacyUnique = own.filter((file) => !legacyCalendar.has(file));
    const legacyFiles = route.key === "calendar" ? [...legacyCalendar].sort() : route.key === "print" ? appChunks : legacyUnique.length ? legacyUnique : appChunks;
    return { ...route, metric: route.key === "calendar" ? "initial" : route.key === "print" ? "own-app-chunks" : "incremental", initialFiles, files, legacyFiles };
  });
}

function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

export function readSizeGraphs(directory = ".") {
  const read = (file) => readFileSync(join(directory, file));
  const appBytes = read(".next/app-build-manifest.json");
  const baseBytes = read(".next/build-manifest.json");
  const appManifest = JSON.parse(appBytes);
  const baseManifest = JSON.parse(baseBytes);
  const htmlByRoute = Object.fromEntries(ROUTES.map((route) => [route.key, read(`out/${route.html}`).toString("utf8")]));
  const routes = selectSizeGraphs({ appManifest, baseManifest, htmlByRoute });
  const chunks = Object.fromEntries([...new Set(routes.flatMap((route) => route.initialFiles))].sort().map((file) => {
    const bytes = read(`.next/${file}`);
    const exportedBytes = read(`out/_next/${file}`);
    if (!bytes.equals(exportedBytes)) fail(`.next and out disagree for ${file}`);
    return [file, { bytes: bytes.length, gzipBytes: gzipSync(bytes, { level: 9 }).length, sha256: digest(bytes) }];
  }));
  const git = (...args) => execFileSync("git", args, { cwd: directory, encoding: "utf8", windowsHide: true }).trim();
  return {
    source: { head: git("rev-parse", "HEAD"), branch: git("branch", "--show-current"), dirty: git("status", "--porcelain").length > 0 },
    manifestSha256: { app: digest(appBytes), base: digest(baseBytes) },
    pageCount: Object.keys(appManifest.pages).length,
    chunks,
    routes: routes.map((route) => ({ ...route, gzipBytes: route.files.reduce((total, file) => total + chunks[file].gzipBytes, 0), legacyGzipBytes: route.legacyFiles.reduce((total, file) => total + chunks[file].gzipBytes, 0) })),
  };
}

export function stageSizeFiles(files, directory = ".") {
  const root = resolve(directory);
  const staging = resolve(root, ".size-limit-work");
  if (!staging.startsWith(`${root}${sep}`)) fail("staging directory is outside the app");
  const unique = [...new Set(files)].sort().map(chunkPath);
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  return new Map(unique.map((file, index) => {
    const target = join(staging, `chunk-${index}.js`);
    copyFileSync(join(directory, ".next", file), target);
    return [file, target.replaceAll("\\", "/")];
  }));
}
