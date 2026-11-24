import { expect, type Page } from "@playwright/test";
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

export async function runAxe(
  page: Page,
  route: RouteSpec,
): Promise<FlatViolation[]> {
  await injectAxe(page);
  const result = await page.evaluate(
    async (tags) => {
      const w = window as unknown as {
        axe: {
          run: (
            context: Document,
            options: unknown,
          ) => Promise<{ violations: unknown[] }>;
        };
      };
      return w.axe.run(document, { runOnly: { type: "tag", values: tags } });
    },
    [...WCAG_TAGS],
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
): { unexcepted: FlatViolation[]; stale: AcceptedException[]; used: string[] } {
  const used = new Set<string>();
  const unexcepted = violations.filter((violation) => {
    const match = exceptions.find((exception) => {
      if (exception.rule !== violation.rule) return false;
      if (exception.route !== "*" && exception.route !== violation.route) {
        return false;
      }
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

/** Drop last run's axe reports so a stale artifact cannot satisfy the stale check. */
export function clearAxeReports(): void {
  const dir = path.join(process.cwd(), "..", "qa-evidence", "a11y");
  if (!fs.existsSync(dir)) return;
  for (const file of fs.readdirSync(dir)) {
    if (file.startsWith("axe-") && file.endsWith(".json")) {
      fs.unlinkSync(path.join(dir, file));
    }
  }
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
