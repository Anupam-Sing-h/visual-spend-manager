import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { dismissOnboardingIfPresent, openQuickLogDrawer } from "./helpers";

export interface RouteSpec {
  name: string;
  path: string;
  ready: string;
  seed?: boolean;
}

export const PUBLIC_ROUTES: RouteSpec[] = [
  { name: "calendar", path: "/", ready: "calendar-grid", seed: true },
  { name: "categories", path: "/categories", ready: "manager-root", seed: true },
  { name: "reports", path: "/reports", ready: "reports-header", seed: true },
  { name: "ledger", path: "/ledger", ready: "ledger-view", seed: true },
  { name: "settings", path: "/settings", ready: "settings-vault-card" },
  { name: "settings-theme", path: "/settings/theme", ready: "theme-palette-grid" },
  { name: "settings-backup", path: "/settings/backup", ready: "vault-status-hero" },
  { name: "print-report", path: "/print/report", ready: "printable-statement" },
  { name: "not-found", path: "/__a11y_not_found__", ready: "not-found" },
];

/**
 * v2 palettes only, mirroring V2_THEMES in src/lib/theme-config.ts. The
 * theme sweep never audits a legacy theme: those are frozen byte-for-byte
 * and covered by the frost-light-scoped contrast waiver.
 */
export const V2_THEMES = [
  "porcelain",
  "sandstone",
  "evergreen",
  "midnight",
] as const;

export type V2Theme = (typeof V2_THEMES)[number];

/** Contrast-only scan for the theme sweep (issue #42 follow-up 1). */
export const CONTRAST_ONLY = ["color-contrast"];

export interface AxeNode {
  target: Array<string | string[]>;
  html: string;
}

export interface AxeViolation {
  id: string;
  impact: string | null;
  help: string;
  helpUrl: string;
  tags: string[];
  nodes: AxeNode[];
}

export interface FlatViolation {
  route: string;
  rule: string;
  impact: string | null;
  help: string;
  helpUrl: string;
  tags: string[];
  selectors: string[];
  html: string[];
}

export interface AcceptedException {
  id: string;
  route: string;
  rule: string;
  selector?: string;
  /** Boot theme this exception covers; omit when it applies to any theme. */
  theme?: string;
  reason: string;
  owner: string;
  signedOffAt: string;
  reviewBy?: string;
}

/** Report-only mode collects evidence without failing the suite. */
export const REPORT_ONLY = process.env.A11Y_REPORT_ONLY === "1";

const WCAG_TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
  "best-practice",
] as const;

const WCAG_ONLY = new Set(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]);

export async function waitForRoute(page: Page, route: RouteSpec): Promise<void> {
  if (route.name === "not-found") {
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible({
      timeout: 20000,
    });
  } else {
    await expect(page.getByTestId(route.ready)).toBeVisible({ timeout: 20000 });
  }
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await page.waitForTimeout(150);
}

/**
 * Save one deterministic expense so charts, rows and drawers have real data.
 * The boot seed already provides the starter taxonomy.
 */
export async function seedExpense(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByTestId("calendar-grid")).toBeVisible({ timeout: 20000 });
  await dismissOnboardingIfPresent(page);
  await openQuickLogDrawer(page);
  for (const key of ["4", "2", ".", "5", "0"]) {
    await page.getByTestId(`key-${key}`).click();
  }
  await page.getByTestId("browse-toggle").click();
  await page
    .locator('[data-testid="browse-parent"]:not([disabled])')
    .first()
    .click();
  await page.getByTestId("browse-leaf").first().click();
  await expect(page.getByTestId("sheet-content")).toBeHidden({ timeout: 15000 });
}

export async function gotoRoute(page: Page, route: RouteSpec): Promise<void> {
  if (route.seed) await seedExpense(page);
  await page.goto(route.path);
  await waitForRoute(page, route);
}

export async function injectAxe(page: Page): Promise<void> {
  const axePath = path.join(
    process.cwd(),
    "node_modules",
    "axe-core",
    "axe.min.js",
  );
  if (!fs.existsSync(axePath)) {
    throw new Error(`axe-core not found at ${axePath}. Run npm ci in aura-spend.`);
  }
  await page.addScriptTag({ path: axePath });
}

export interface AxeRunOptions {
  /** Restrict the scan to specific axe rule ids, for example contrast-only. */
  rules?: string[];
}

export async function runAxe(
  page: Page,
  route: RouteSpec,
  options: AxeRunOptions = {},
): Promise<FlatViolation[]> {
  await injectAxe(page);
  const result = await page.evaluate(
    async ({ tags, rules }) => {
      const w = window as unknown as {
        axe: {
          run: (
            context: Document,
            options: unknown,
          ) => Promise<{ violations: unknown[] }>;
        };
      };
      const runOnly = rules
        ? { type: "rule", values: rules }
        : { type: "tag", values: tags };
      return w.axe.run(document, { runOnly });
    },
    { tags: [...WCAG_TAGS], rules: options.rules ?? null },
  );
  const violations = (result.violations ?? []) as AxeViolation[];
  return violations
    .filter(
      (violation) =>
        violation.tags.some((tag) => WCAG_ONLY.has(tag)) ||
        violation.impact === "critical" ||
        violation.impact === "serious",
    )
    .map((violation) => ({
      route: route.name,
      rule: violation.id,
      impact: violation.impact,
      help: violation.help,
      helpUrl: violation.helpUrl,
      tags: violation.tags,
      selectors: violation.nodes.flatMap((node) =>
        node.target.map((target) =>
          Array.isArray(target) ? target.join(" ") : target,
        ),
      ),
      html: violation.nodes.map((node) => node.html),
    }));
}

export function loadExceptions(): AcceptedException[] {
  const file = path.join(process.cwd(), "a11y", "accepted-exceptions.json");
  if (!fs.existsSync(file)) return [];
  const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as {
    exceptions?: AcceptedException[];
  };
  return parsed.exceptions ?? [];
}

export function applyExceptions(
  violations: FlatViolation[],
  exceptions: AcceptedException[],
  routeName: string,
  theme?: string,
): { unexcepted: FlatViolation[]; stale: AcceptedException[]; used: string[] } {
  const used = new Set<string>();
  const unexcepted = violations.filter((violation) => {
    const match = exceptions.find((exception) => {
      if (exception.rule !== violation.rule) return false;
      if (exception.route !== "*" && exception.route !== violation.route) {
        return false;
      }
      if (exception.theme && exception.theme !== theme) return false;
      if (
        exception.selector &&
        !violation.selectors.some((selector) =>
          selector.includes(exception.selector!),
        )
      ) {
        return false;
      }
      return true;
    });
    if (match) used.add(match.id);
    return !match;
  });
  return {
    unexcepted,
    stale: exceptions.filter(
      (exception) =>
        exception.route !== "*" &&
        exception.route === routeName &&
        // A theme-scoped route exception is only judgeable by a run of its
        // own theme; other-theme runs of the same route must not flag it.
        (exception.theme === undefined || exception.theme === theme) &&
        !used.has(exception.id),
    ),
    used: [...used],
  };
}

/**
 * Union of exception ids used by every route report. The final audit test
 * uses this for the global stale check.
 */
export function collectUsedExceptions(): Set<string> {
  const dir = path.join(process.cwd(), "..", "qa-evidence", "a11y");
  if (!fs.existsSync(dir)) return new Set();
  const used = new Set<string>();
  for (const file of fs.readdirSync(dir)) {
    if (!file.startsWith("axe-") || !file.endsWith(".json")) continue;
    const parsed = JSON.parse(
      fs.readFileSync(path.join(dir, file), "utf8"),
    ) as { used?: string[] };
    for (const id of parsed.used ?? []) used.add(id);
  }
  return used;
}

export function writeA11yReport(name: string, data: unknown): string {
  const dir = path.join(process.cwd(), "..", "qa-evidence", "a11y");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name);
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
  return file;
}

export function expectClean(
  label: string,
  unexcepted: FlatViolation[],
  stale: AcceptedException[],
): void {
  if (REPORT_ONLY) {
    expect(Array.isArray(unexcepted)).toBe(true);
    return;
  }
  expect(
    stale.map((exception) => exception.id),
    `${label}: stale accepted exceptions`,
  ).toEqual([]);
  expect(
    unexcepted.map(
      (violation) =>
        `${violation.rule} (${violation.impact ?? "unknown"}): ${violation.selectors.join(", ")}`,
    ),
    `${label}: unexcepted a11y violations`,
  ).toEqual([]);
}

/**
 * Boot the app in a theme the way a returning user experiences it: write
 * the persisted key ("auraspend-theme", THEME_STORAGE_KEY in
 * src/lib/theme-config.ts) before first paint, so the inline bootstrap in
 * src/app/layout.tsx applies it and the store hydrates from the DOM.
 * The key is hard-coded because e2e specs do not import src modules; the
 * expectedTheme assertion in auditSurface fails loudly if the two drift.
 * Must run before the first navigation of the page.
 */
export async function bootTheme(page: Page, theme: V2Theme): Promise<void> {
  await page.addInitScript(
    (themeName: string) => {
      window.localStorage.setItem("auraspend-theme", themeName);
    },
    theme,
  );
}

/** Observed boot theme, read back from the DOM after the route is ready. */
export async function readTheme(page: Page): Promise<string | undefined> {
  return page.evaluate(() => document.documentElement.dataset.theme);
}

export interface WaitForAnimationsOptions {
  /** Maximum time to wait for finite animations (defaults to 1000ms). */
  timeout?: number;
  /** Re-throw timeout errors instead of scanning mid-flight (default false). */
  throwOnTimeout?: boolean;
  /** Optional selector whose vertical transform offset must settle at 0. */
  settledSelector?: string;
}

/**
 * Wait for finite CSS animations and transitions to finish while treating
 * infinite animations (such as spinners) as settled.
 */
export async function waitForFiniteAnimations(
  page: Page,
  options: WaitForAnimationsOptions = {},
): Promise<void> {
  const { timeout = 1000, throwOnTimeout = false, settledSelector } = options;
  const run = page.waitForFunction(
    (selector: string | null) => {
      const animationsSettled = document
        .getAnimations()
        .every(
          (animation) =>
            animation.playState === "finished" ||
            (animation.effect?.getTiming().iterations ?? 0) === Infinity,
        );
      if (!animationsSettled) return false;
      if (!selector) return true;
      const root = document.querySelector<HTMLElement>(selector);
      if (!root) return false;
      const transform = getComputedStyle(root).transform;
      if (!transform || transform === "none") return true;
      const matrix = new DOMMatrixReadOnly(transform);
      return Math.abs(matrix.m42) < 0.01;
    },
    settledSelector ?? null,
    { timeout },
  );
  if (throwOnTimeout) {
    await run;
  } else {
    await run.catch(() => undefined);
  }
}

export interface AuditSurfaceOptions {
  /** Expected boot theme; also switches the report to the theme sweep naming. */
  expectedTheme?: V2Theme;
  /** Restrict the scan to specific axe rule ids (contrast-only sweep). */
  rules?: string[];
}

/**
 * Audit one rendered surface: run axe, apply exceptions against the
 * observed boot theme, write the report and enforce the gate. Default runs
 * (no expectedTheme) boot the app default and write axe-<route>.json;
 * theme sweep runs assert the boot theme and write
 * axe-theme-<theme>-<route>.json.
 */
export async function auditSurface(
  page: Page,
  route: RouteSpec,
  options: AuditSurfaceOptions = {},
): Promise<void> {
  const theme = await readTheme(page);
  if (options.expectedTheme) {
    expect(theme, `${route.name}: boot theme`).toBe(options.expectedTheme);
  }
  // Heat-bloom and chart staggers fade cells in from opacity 0 for up to
  // ~350ms after mount; scanning mid-animation yields phantom contrast
  // findings on whichever cells happen to be mid-flight.
  await waitForFiniteAnimations(page);
  const violations = await runAxe(page, route, { rules: options.rules });
  const { unexcepted, stale, used } = applyExceptions(
    violations,
    loadExceptions(),
    route.name,
    theme,
  );
  const reportName = options.expectedTheme
    ? `axe-theme-${theme}-${route.name}.json`
    : `axe-${route.name}.json`;
  writeA11yReport(reportName, {
    route: route.name,
    path: route.path,
    theme,
    generatedAt: new Date().toISOString(),
    violations,
    unexcepted,
    used,
  });
  if (REPORT_ONLY) {
    test.info().annotations.push({
      type: "a11y",
      description: `${theme ?? "unknown"}/${route.name}: ${violations.length} total, ${unexcepted.length} unexcepted`,
    });
  }
  expectClean(
    options.expectedTheme ? `${theme}/${route.name}` : route.name,
    unexcepted,
    stale,
  );
}
