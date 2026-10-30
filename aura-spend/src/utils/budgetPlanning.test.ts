import { describe, expect, it } from "vitest";
import { hydrateCategoryTree } from "./categoryTree";
import { allocationBalance, childTargetTotal, hasOverAllocation, hasOverTargetDescendant, isOverTarget } from "./budgetPlanning";
import type { CategoryNode } from "@/types/models";

function category(id: string, parentId: string | null, cap?: number): CategoryNode {
  return { id, parentId, name: id, icon: "tag", colorHex: "#34C759", orderIndex: 0,
    createdAt: "2026-10-01T00:00:00.000Z", updatedAt: "2026-10-01T00:00:00.000Z",
    isDeleted: false, syncStatus: "local_only", version: 1, monthlyBudgetCapCents: cap };
}

describe("budget planning diagnostics", () => {
  it.each([
    [0, 100, 0, 0], [100, 0, 0, 100], [100, 100, 0, 0], [100, 150, 50, 0],
  ])("cap %i and assigned %i distinguish over-allocation from unallocated room", (cap, assigned, over, room) => {
    expect(allocationBalance(cap, assigned)).toEqual({ overAllocatedCents: over, unallocatedCents: room });
  });

  it("finds descendant attention while preserving the under-target parent envelope", () => {
    const [root] = hydrateCategoryTree([
      category("root", null, 1000), category("child", "root", 100), category("leaf", "child", 200),
    ], new Map([["leaf", 150]]));
    expect(childTargetTotal(root!)).toBe(100);
    expect(isOverTarget(root!)).toBe(false);
    expect(hasOverTargetDescendant(root!)).toBe(true);
    expect(hasOverAllocation(root!)).toBe(true);
    expect(root!.totalBudgetCapCents).toBe(1000);
  });

  it("zero and missing own caps derive children; wholly uncapped spend is never category-over", () => {
    const [root] = hydrateCategoryTree([category("root", null, 0), category("child", "root", 50)]);
    expect(root!.totalBudgetCapCents).toBe(50);
    expect(hasOverAllocation(root!)).toBe(false);
    expect(hasOverTargetDescendant(root!)).toBe(false);
    const [uncapped] = hydrateCategoryTree([category("uncapped", null)], new Map([["uncapped", 9999]]));
    expect(isOverTarget(uncapped!)).toBe(false);
  });

  it("root targets explain an all-capped month-over case without treating warnings as spent amounts", () => {
    const roots = hydrateCategoryTree([category("a", null, 600), category("b", null, 600)], new Map([["a", 550], ["b", 550]]));
    expect(roots.some(isOverTarget)).toBe(false);
    const assigned = roots.reduce((sum, root) => sum + root.totalBudgetCapCents, 0);
    expect(allocationBalance(1000, assigned).overAllocatedCents).toBe(200);
    expect(roots.reduce((sum, root) => sum + root.totalMonthlySpentCents, 0) - 1000).toBe(100);
  });
});
