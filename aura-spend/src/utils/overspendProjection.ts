import type { CategoryNode, Cents, CategoryTreeItem, UUID } from "@/types/models";
import { flattenCategoryTree, hydrateCategoryTree } from "./categoryTree";

export interface OverspendTransaction {
  id: UUID;
  amountCents: Cents;
  date: string;
  type: "expense" | "income" | "transfer";
  categoryId: UUID;
  isDeleted?: boolean;
}

export interface OverspendProposal {
  amountCents: Cents;
  date: string;
  categoryId: UUID | null;
  type: "expense" | "income" | "transfer";
}

export interface OverspendProjectionInput {
  nodes: readonly CategoryNode[];
  monthTransactions: readonly OverspendTransaction[];
  monthBudgetCents?: Cents | null;
  proposal: OverspendProposal;
  original?: OverspendTransaction | null;
}

interface CrossingBase {
  month: string;
  capCents: Cents;
  afterCents: Cents;
  overageCents: Cents;
}

export interface MonthOverspendCrossing extends CrossingBase {
  kind: "month";
}

export interface CategoryOverspendCrossing extends CrossingBase {
  kind: "category";
  categoryId: UUID;
  name: string;
}

export type OverspendCrossing =
  | MonthOverspendCrossing
  | CategoryOverspendCrossing;

function assertInteger(value: Cents, label: string): void {
  if (!Number.isInteger(value)) {
    throw new RangeError(`${label} requires integer cents (I01)`);
  }
}

function monthOf(date: string): string {
  return date.slice(0, 7);
}

function addSpend(
  totals: Map<UUID, Cents>,
  categoryId: UUID,
  amountCents: Cents
): void {
  totals.set(categoryId, (totals.get(categoryId) ?? 0) + amountCents);
}

function indexTree(roots: readonly CategoryTreeItem[]): Map<UUID, CategoryTreeItem> {
  return new Map(flattenCategoryTree(roots).map((item) => [item.id, item]));
}

function categoryChain(
  categoryId: UUID | null,
  byId: ReadonlyMap<UUID, CategoryTreeItem>
): CategoryTreeItem[] {
  if (categoryId === null) return [];
  const chain: CategoryTreeItem[] = [];
  let current = byId.get(categoryId);
  while (current !== undefined) {
    chain.unshift(current);
    current =
      current.parentId === null ? undefined : byId.get(current.parentId);
  }
  return chain;
}

/**
 * Returns only limits that cross from at-or-under to over as a result of the
 * proposal. Month first, then the proposed category's ancestor chain.
 */
export function findNewOverspendCrossings(
  input: OverspendProjectionInput
): OverspendCrossing[] {
  const { nodes, monthTransactions, proposal, original } = input;
  assertInteger(proposal.amountCents, "proposal amount");
  if (proposal.amountCents < 0) {
    throw new RangeError("proposal amount cannot be negative");
  }
  if (proposal.type !== "expense") return [];
  const monthCap = input.monthBudgetCents ?? 0;
  assertInteger(monthCap, "month budget");

  const month = monthOf(proposal.date);
  const rows = monthTransactions.filter(
    (row) =>
      row.isDeleted !== true &&
      row.type === "expense" &&
      monthOf(row.date) === month
  );

  const originalInMonth =
    original !== null &&
    original !== undefined &&
    original.type === "expense" &&
    monthOf(original.date) === month
      ? original
      : null;
  const originalRow = originalInMonth
    ? rows.find((row) => row.id === originalInMonth.id)
    : undefined;
  const missingOriginal = originalInMonth !== null && originalRow === undefined
    ? originalInMonth
    : null;

  const beforeDirect = new Map<UUID, Cents>();
  let monthBefore = 0;
  for (const row of rows) {
    addSpend(beforeDirect, row.categoryId, row.amountCents);
    monthBefore += row.amountCents;
  }
  if (missingOriginal !== null) {
    addSpend(beforeDirect, missingOriginal.categoryId, missingOriginal.amountCents);
    monthBefore += missingOriginal.amountCents;
  }

  const afterDirect = new Map(beforeDirect);
  let monthAfter = monthBefore;
  if (originalInMonth !== null) {
    addSpend(afterDirect, originalInMonth.categoryId, -originalInMonth.amountCents);
    monthAfter -= originalInMonth.amountCents;
  }
  if (proposal.categoryId !== null) {
    addSpend(afterDirect, proposal.categoryId, proposal.amountCents);
  }
  monthAfter += proposal.amountCents;

  const crossings: OverspendCrossing[] = [];
  if (monthCap > 0 && monthBefore <= monthCap && monthAfter > monthCap) {
    crossings.push({
      kind: "month",
      month,
      capCents: monthCap,
      afterCents: monthAfter,
      overageCents: monthAfter - monthCap,
    });
  }

  const beforeById = indexTree(hydrateCategoryTree(nodes, beforeDirect));
  const afterById = indexTree(hydrateCategoryTree(nodes, afterDirect));
  for (const item of categoryChain(proposal.categoryId, afterById)) {
    const capCents = item.totalBudgetCapCents;
    if (capCents <= 0) continue;
    const beforeCents = beforeById.get(item.id)?.totalMonthlySpentCents ?? 0;
    const afterCents = item.totalMonthlySpentCents;
    if (beforeCents <= capCents && afterCents > capCents) {
      crossings.push({
        kind: "category",
        categoryId: item.id,
        name: item.name,
        month,
        capCents,
        afterCents,
        overageCents: afterCents - capCents,
      });
    }
  }

  return crossings;
}

export function sameOverspendCrossings(
  a: readonly OverspendCrossing[],
  b: readonly OverspendCrossing[]
): boolean {
  if (a.length !== b.length) return false;
  return a.every((left, index) => {
    const right = b[index];
    if (right === undefined || left.kind !== right.kind) return false;
    if (left.kind === "category" && right.kind === "category") {
      if (left.categoryId !== right.categoryId || left.name !== right.name) {
        return false;
      }
    }
    return (
      left.month === right.month &&
      left.capCents === right.capCents &&
      left.afterCents === right.afterCents &&
      left.overageCents === right.overageCents
    );
  });
}
