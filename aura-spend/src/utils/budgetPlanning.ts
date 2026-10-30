import type { CategoryTreeItem, Cents } from "@/types/models";

export function allocationBalance(capCents: Cents, assignedCents: Cents) {
  return {
    overAllocatedCents: capCents > 0 ? Math.max(0, assignedCents - capCents) : 0,
    unallocatedCents: capCents > 0 ? Math.max(0, capCents - assignedCents) : 0,
  };
}

export function childTargetTotal(node: CategoryTreeItem): Cents {
  return node.children.reduce((sum, child) => sum + child.totalBudgetCapCents, 0);
}

export function hasOverTargetDescendant(node: CategoryTreeItem): boolean {
  return node.children.some((child) => isOverTarget(child) || hasOverTargetDescendant(child));
}

export function isOverTarget(node: CategoryTreeItem): boolean {
  return node.totalBudgetCapCents > 0 && node.totalMonthlySpentCents > node.totalBudgetCapCents;
}

export function hasOverAllocation(node: CategoryTreeItem): boolean {
  return allocationBalance(node.monthlyBudgetCapCents ?? 0, childTargetTotal(node)).overAllocatedCents > 0
    || node.children.some(hasOverAllocation);
}
