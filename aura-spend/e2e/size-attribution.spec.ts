import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

type Attribution = {
  chunks: Record<string, { sha256: string }>;
  routes: { key: string; initialFiles: string[] }[];
};

for (const [key, url] of [["calendar", "/"], ["reports", "/reports"], ["ledger", "/ledger"]]) {
  test(`${key} serves the audited initial script graph and survives reload`, async ({ page }) => {
    const attribution = JSON.parse(readFileSync(".next/size-attribution.json", "utf8")) as Attribution;
    const expected = attribution.routes.find((route) => route.key === key)!.initialFiles;
    const readyTestId = key === "ledger" ? "ledger-view" : key === "reports" ? "reports-header" : "calendar-header";
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const response = await page.goto(url);
    expect(response?.status()).toBe(200);
    const html = await response!.text();
    const scripts = [...new Set([...html.matchAll(/<script\b([^>]*)>/gi)].flatMap((match) => {
      if (/\bnomodule\b/i.test(match[1])) return [];
      const source = /\bsrc="\/_next\/([^"]+)"/.exec(match[1]);
      return source ? [decodeURIComponent(source[1])] : [];
    }))].sort();
    expect(scripts).toEqual(expected);
    await expect(page.locator("main")).toBeVisible();
    await expect(page.getByTestId(readyTestId)).toBeVisible({ timeout: 15_000 });
    for (const file of expected) {
      const script = await page.request.get(`/_next/${file}`);
      expect(script.status(), file).toBe(200);
      expect(createHash("sha256").update(await script.body()).digest("hex"), file).toBe(attribution.chunks[file].sha256);
    }
    await page.reload();
    await expect(page.getByTestId(readyTestId)).toBeVisible({ timeout: 15_000 });
    expect(errors).toEqual([]);
  });
}
