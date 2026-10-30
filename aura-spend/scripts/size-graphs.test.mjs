import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { test } from "node:test";
import { initialHtmlScripts, readSizeGraphs, selectSizeGraphs, stageSizeFiles } from "./size-graphs.mjs";

const root = "static/chunks/app/layout.js";
const shell = "static/chunks/app/(shell)/layout.js";
const calendar = "static/chunks/app/(shell)/page.js";
const reports = "static/chunks/app/(shell)/reports/page.js";
const ledger = "static/chunks/app/(shell)/ledger/page.js";
const print = "static/chunks/app/print/report/page.js";
const dexie = "static/chunks/dexie.js";
const polyfill = "static/chunks/polyfills.js";
const scripts = (files) => files.map((file) => `<script src="/_next/${file}" async></script>`).join("");

function fixture() {
  return {
    appManifest: { pages: {
      "/layout": [root, dexie, "static/css/app.css"],
      "/(shell)/layout": [shell, dexie],
      "/(shell)/page": [calendar, polyfill],
      "/(shell)/reports/page": [reports, dexie],
      "/(shell)/ledger/page": [ledger, dexie],
      "/print/report/page": [print, dexie],
      ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`/other-${i}/page`, [`static/chunks/other-${i}.js`]])),
    } },
    baseManifest: { polyfillFiles: [polyfill] },
    htmlByRoute: {
      calendar: scripts([root, shell, calendar, dexie]) + `<script noModule src="/_next/${polyfill}"></script>`,
      reports: scripts([root, shell, reports, dexie]),
      ledger: scripts([root, shell, ledger, dexie]),
      print: scripts([root, print, dexie]),
    },
  };
}

function temporaryDirectory(t) {
  const directory = resolve(mkdtempSync(join(tmpdir(), "aura-size-")));
  const temporaryRoot = resolve(tmpdir()) + sep;
  assert.ok(directory.startsWith(temporaryRoot));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function write(directory, file, contents) {
  const path = join(directory, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
}

test("shared storage already loaded by layouts is not billed to reports or ledger", () => {
  const routes = selectSizeGraphs(fixture());
  assert.deepEqual(routes[0].files, [shell, calendar, root, dexie].sort());
  assert.deepEqual(routes[1].files, [reports]);
  assert.deepEqual(routes[2].files, [ledger]);
  assert.deepEqual(routes[1].legacyFiles, [reports, dexie].sort());
  assert.deepEqual(routes[2].legacyFiles, [ledger, dexie].sort());
});

test("initial scripts include async, deduplicate URLs and exclude nomodule polyfills", () => {
  assert.deepEqual(initialHtmlScripts(`<script>inline()</script><script async src='/_next/${root}'></script><script SRC="/_next/${root}"></script><script NOMODULE src="/_next/${polyfill}"></script>`), [root]);
});

test("a distinct route dependency stays in its incremental budget", () => {
  const input = fixture();
  input.appManifest.pages["/(shell)/reports/page"].push("static/chunks/chart.js");
  input.htmlByRoute.reports += scripts(["static/chunks/chart.js"]);
  assert.deepEqual(selectSizeGraphs(input)[1].files, [reports, "static/chunks/chart.js"].sort());
});

test("moving a dependency between page and layout entries preserves measured route costs", () => {
  const input = fixture();
  const before = selectSizeGraphs(input).map((route) => route.files);
  input.appManifest.pages["/layout"] = [root];
  input.appManifest.pages["/(shell)/layout"] = [shell];
  input.appManifest.pages["/(shell)/page"].push(dexie);
  input.appManifest.pages["/print/report/page"].push(dexie);
  for (const entry of Object.values(input.appManifest.pages)) entry.reverse();
  assert.deepEqual(selectSizeGraphs(input).map((route) => route.files), before);
});

test("print retains its own app-chunk metric while exposing its full initial graph", () => {
  const route = selectSizeGraphs(fixture())[3];
  assert.deepEqual(route.files, [print]);
  assert.deepEqual(route.initialFiles, [root, print, dexie].sort());
  assert.equal(route.metric, "own-app-chunks");
});

test("CSS and legacy polyfills do not enter a JavaScript budget", () => {
  const route = selectSizeGraphs(fixture())[0];
  assert.deepEqual(route.files, [shell, calendar, root, dexie].sort());
});

test("a truncated 13-entry manifest fails instead of producing a small result", () => {
  const input = fixture();
  delete input.appManifest.pages["/other-7/page"];
  assert.throws(() => selectSizeGraphs(input), /at least 14/);
});

test("every required ancestor is mandatory and must contain JavaScript", () => {
  for (const value of [undefined, [], "not-an-array", ["static/css/only.css"]]) {
    const input = fixture();
    input.appManifest.pages["/(shell)/layout"] = value;
    assert.throws(() => selectSizeGraphs(input), /manifest entry \/\(shell\)\/layout/);
  }
});

test("manifest script omissions and unexpected exported scripts both fail", () => {
  const missing = fixture();
  missing.htmlByRoute.calendar = scripts([calendar, root, shell]);
  assert.throws(() => selectSizeGraphs(missing), /missing in HTML.*dexie/);
  const unexpected = fixture();
  unexpected.htmlByRoute.ledger += scripts(["static/chunks/extra.js"]);
  assert.throws(() => selectSizeGraphs(unexpected), /unexpected in HTML.*extra/);
});

test("invalid manifests, absent scripts and external scripts are rejected", () => {
  assert.throws(() => selectSizeGraphs({ ...fixture(), appManifest: { pages: [] } }), /at least 14/);
  assert.throws(() => selectSizeGraphs({ ...fixture(), baseManifest: {} }), /polyfillFiles/);
  assert.throws(() => initialHtmlScripts(undefined), /HTML is missing/);
  assert.throws(() => initialHtmlScripts("<html></html>"), /no modern initial scripts/);
  assert.throws(() => initialHtmlScripts('<script src="https://other.invalid/a.js"></script>'), /unexpected initial script/);
  assert.throws(() => initialHtmlScripts('<script src="/_next/static/../a.js"></script>'), /invalid chunk path/);
});

test("an empty increment is rejected rather than converted to a missing-file pass", () => {
  const input = fixture();
  input.appManifest.pages["/(shell)/reports/page"] = [calendar];
  input.htmlByRoute.reports = input.htmlByRoute.calendar;
  assert.throws(() => selectSizeGraphs(input), /reports has no measurable chunks/);
});

test("chunk renames preserve shared versus incremental attribution", () => {
  const input = fixture();
  for (const entry of Object.values(input.appManifest.pages)) {
    for (let i = 0; i < entry.length; i++) entry[i] = entry[i].replace("dexie.js", "a-new-hash.js");
  }
  for (const key of Object.keys(input.htmlByRoute)) input.htmlByRoute[key] = input.htmlByRoute[key].replaceAll("dexie.js", "a-new-hash.js");
  assert.deepEqual(selectSizeGraphs(input)[1].files, [reports]);
});

test("formerly colliding paths stage as separate files with exact original bytes", (t) => {
  const directory = temporaryDirectory(t);
  const first = "static/chunks/app/(shell)/page.js";
  const second = "static/chunks/app/_shell_/page.js";
  write(directory, `.next/${first}`, "first");
  write(directory, `.next/${second}`, "second");
  const staged = stageSizeFiles([first, second, first], directory);
  assert.equal(staged.size, 2);
  assert.equal(readFileSync(staged.get(first), "utf8"), "first");
  assert.equal(readFileSync(staged.get(second), "utf8"), "second");
  assert.notEqual(staged.get(first), staged.get(second));
});

test("missing source files and failed copies cannot silently disappear", (t) => {
  assert.throws(() => stageSizeFiles([root], temporaryDirectory(t)), /ENOENT/);
});

test("mismatched .next and exported bytes fail before sizes can be reported", (t) => {
  const directory = temporaryDirectory(t);
  const input = fixture();
  write(directory, ".next/app-build-manifest.json", JSON.stringify(input.appManifest));
  write(directory, ".next/build-manifest.json", JSON.stringify(input.baseManifest));
  for (const [key, html] of Object.entries(input.htmlByRoute)) {
    write(directory, `out/${key === "calendar" ? "index" : key === "print" ? "print/report" : key}.html`, html);
  }
  const files = selectSizeGraphs(input).flatMap((route) => route.initialFiles);
  for (const file of files) {
    write(directory, `.next/${file}`, "built");
    write(directory, `out/_next/${file}`, "stale");
  }
  assert.throws(() => readSizeGraphs(directory), /\.next and out disagree/);
});
