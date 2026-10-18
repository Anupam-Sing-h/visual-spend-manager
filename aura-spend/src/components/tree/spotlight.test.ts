import { describe, expect, it } from "vitest";
import type { CategoryTreeItem } from "@/types/models";
import { computeSpotlightPlan } from "./spotlight";

/**
 * P2-06 spotlight path math — pure over-budget path detection on the
 * UNPRUNED forest. Over-budget uses the CATEGORY ladder (ratio > 1,
 * strictly — exactly 100% stays near; the calendar ≥100% rule does NOT
 * apply here).
 */

let seq = 0;
function node(
  name: string,
  spent: number,
  cap: number,
  children: CategoryTreeItem[] = []
): CategoryTreeItem {
  seq += 1;
  return {
    id: `id-${seq}`,
    name,
    icon: "tag",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 0,
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
    depth: 0,
    path: name,
    children,
    totalMonthlySpentCents: spent,
    totalBudgetCapCents: cap,
  };
}

describe("computeSpotlightPlan", () => {
  it("returns empty hands on a calm forest", () => {
    const plan = computeSpotlightPlan([node("Food", 50_000, 100_000)]);
    expect(plan.overIds).toEqual([]);
    expect(plan.keepIds.size).toBe(0);
  });

  it("collects over nodes with their ancestor chains", () => {
    const leaf = node("Cafes", 65_000, 50_000); // 130% → over
    const mid = node("Dining", 10_000, 100_000, [leaf]);
    const root = node("Food", 10_000, 100_000, [mid]);
    const plan = computeSpotlightPlan([root]);
    expect(plan.overIds).toEqual([leaf.id]);
    expect(plan.keepIds).toEqual(new Set([root.id, mid.id, leaf.id]));
  });

  it("keeps an over node's descendants lit (they drive the overspend)", () => {
    const grand = node("Beans", 40_000, 0);
    const over = node("Cafes", 65_000, 50_000, [grand]);
    const plan = computeSpotlightPlan([over]);
    expect(plan.overIds).toEqual([over.id]);
    expect(plan.keepIds.has(grand.id)).toBe(true);
  });

  it("exactly-at-budget is NOT over (category ladder, strictly > 1)", () => {
    const plan = computeSpotlightPlan([node("Exact", 100_000, 100_000)]);
    expect(plan.overIds).toEqual([]);
  });

  it("uncapped nodes never spotlight (no fake 0%)", () => {
    const plan = computeSpotlightPlan([node("Free", 5_000, 0)]);
    expect(plan.overIds).toEqual([]);
  });

  it("orders over nodes shallowest-first across roots", () => {
    const deep = node("Deep", 200_000, 100_000);
    const mid = node("Mid", 0, 0, [deep]);
    const shallow = node("Shallow", 150_000, 100_000);
    const plan = computeSpotlightPlan([
      node("R1", 0, 0, [mid]),
      shallow,
    ]);
    expect(plan.overIds).toEqual([shallow.id, deep.id]);
  });
});
