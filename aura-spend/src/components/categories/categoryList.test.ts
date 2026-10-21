import { describe, expect, it } from "vitest";
import type { CategoryTreeItem } from "@/types/models";
import { budgetPercentOf, categoryAttentionRoots, overTargetParents, sortRoots } from "./categoryList";

let seq = 0;
function item(
  name: string,
  spent: number,
  cap: number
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
    children: [],
    totalMonthlySpentCents: spent,
    totalBudgetCapCents: cap,
  };
}

describe("sortRoots", () => {
  it("forest key preserves today's order exactly", () => {
    const rows = [item("B", 1, 0), item("A", 2, 0)];
    expect(sortRoots(rows, "forest").map((r) => r.name)).toEqual(["B", "A"]);
  });

  it("spend sorts desc with name tiebreak", () => {
    const rows = [
      item("B", 100, 0),
      item("A", 100, 0),
      item("C", 300, 0),
    ];
    expect(sortRoots(rows, "spend").map((r) => r.name)).toEqual([
      "C",
      "A",
      "B",
    ]);
  });

  it("budget sorts by percent desc, uncapped sinks last", () => {
    const rows = [
      item("Free", 999_999, 0),
      item("Half", 50_000, 100_000),
      item("Full", 100_000, 100_000),
    ];
    expect(sortRoots(rows, "budget").map((r) => r.name)).toEqual([
      "Full",
      "Half",
      "Free",
    ]);
  });

  it("name sorts A–Z", () => {
    const rows = [item("C", 0, 0), item("A", 0, 0), item("B", 0, 0)];
    expect(sortRoots(rows, "name").map((r) => r.name)).toEqual([
      "A",
      "B",
      "C",
    ]);
  });
});

describe("overTargetParents + budgetPercentOf", () => {
  it("selects strictly-over parents (100% is at limit)", () => {
    const rows = [
      item("Over", 130_000, 100_000),
      item("Exact", 100_000, 100_000),
      item("Free", 5_000, 0),
    ];
    expect(overTargetParents(rows).map((r) => r.name)).toEqual(["Over"]);
    expect(budgetPercentOf(rows[0]!)).toBe(130);
    expect(budgetPercentOf(rows[2]!)).toBeNull();
  });
  it("surfaces child-over-parent-under without counting the child as root overage", () => {
    const parent = item("Parent", 200, 1000);
    parent.children = [item("Child", 200, 100)];
    expect(categoryAttentionRoots([parent])).toEqual([parent]);
    expect(overTargetParents([parent])).toEqual([]);
  });
  it("surfaces over-allocation even before anything is spent", () => {
    const parent = { ...item("Parent", 0, 100), monthlyBudgetCapCents: 100 };
    parent.children = [item("Child", 0, 200)];
    expect(categoryAttentionRoots([parent])).toEqual([parent]);
  });
});
