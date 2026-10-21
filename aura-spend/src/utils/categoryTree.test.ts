import { describe, expect, it } from "vitest";
import type { CategoryNode, CategoryTreeItem } from "@/types/models";
import {
  CategoryTreeCycleError,
  collectSubtreeIds,
  flattenCategoryTree,
  hydrateCategoryTree,
} from "./categoryTree";

/**
 * S04-T01 — golden fixtures + invariants for the ONE shared rollup
 * computation (TECH §8.3). These tests lock the documented precedences so
 * manager bars, tree-graph badges and future reports can never drift apart.
 */

let seq = 0;
function node(overrides: Partial<CategoryNode> = {}): CategoryNode {
  seq += 1;
  const n = seq;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    name: `Node ${n}`,
    icon: "tag",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 0,
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    isDeleted: false,
    syncStatus: "local_only",
    version: 1,
    ...overrides,
  };
}

function byName(roots: CategoryTreeItem[], name: string): CategoryTreeItem {
  const hit = flattenCategoryTree(roots).find((n) => n.name === name);
  if (!hit) throw new Error(`fixture node '${name}' missing`);
  return hit;
}

/** 3-tier golden forest (TECH §8.3 verification fixture). */
function goldenForest(): CategoryNode[] {
  const food = node({ name: "Food & Dining", monthlyBudgetCapCents: 100_000 });
  const groceries = node({
    name: "Groceries",
    parentId: food.id,
    orderIndex: 1,
    monthlyBudgetCapCents: 60_000,
  });
  const cafes = node({
    name: "Cafes & Coffee",
    parentId: food.id,
    orderIndex: 0,
    monthlyBudgetCapCents: 5_000,
  });
  const espresso = node({
    name: "Espresso Bars",
    parentId: cafes.id,
    orderIndex: 0,
  });
  const transport = node({ name: "Transport", orderIndex: 1 });
  const fuel = node({
    name: "Fuel",
    parentId: transport.id,
    monthlyBudgetCapCents: 40_000,
  });
  return [fuel, cafes, transport, food, groceries, espresso];
}

/** direct expense spend keyed by fixture NAME for readability. */
const GOLDEN_SPEND: Readonly<Record<string, number>> = {
  "Food & Dining": 3_000,
  Groceries: 52_000,
  "Cafes & Coffee": 6_500,
  "Espresso Bars": 900,
  Fuel: 10_000,
};

/** Adapter: translate the name-keyed record into the id-keyed map the fold consumes. */
function spendMapFor(nodes: readonly CategoryNode[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const n of nodes) {
    const amount = GOLDEN_SPEND[n.name];
    if (amount !== undefined) map.set(n.id, amount);
  }
  return map;
}

function hydrateGolden() {
  const nodes = goldenForest();
  return { roots: hydrateCategoryTree(nodes, spendMapFor(nodes)), nodes };
}

describe("hydrateCategoryTree — bottom-up rollups (TECH §8.3)", () => {
  it("nested spent sums equal the manual fold over every tier", () => {
    const { roots } = hydrateGolden();
    expect(roots).toHaveLength(2); // Food & Dining, Transport

    const food = byName(roots, "Food & Dining");
    // direct 3000 + Groceries 52000 + Cafes (direct 6500 + Espresso 900)
    expect(food.totalMonthlySpentCents).toBe(62_400);
    expect(byName(roots, "Cafes & Coffee").totalMonthlySpentCents).toBe(7_400);
    expect(byName(roots, "Espresso Bars").totalMonthlySpentCents).toBe(900);

    const transport = byName(roots, "Transport");
    expect(transport.totalMonthlySpentCents).toBe(10_000);
  });

  it("own cap is the subtree envelope; without one child envelopes are derived", () => {
    const { roots } = hydrateGolden();
    expect(byName(roots, "Food & Dining").totalBudgetCapCents).toBe(100_000);
    // parent without own cap inherits its children's envelopes
    expect(byName(roots, "Transport").totalBudgetCapCents).toBe(40_000);
  });

  it("reinterprets existing caps without rewriting values, including zero own caps", () => {
    const parent = node({ monthlyBudgetCapCents: 100 });
    const child = node({ parentId: parent.id, monthlyBudgetCapCents: 200 });
    const snapshot = JSON.stringify([parent, child]);
    expect(hydrateCategoryTree([parent, child])[0]!.totalBudgetCapCents).toBe(100);
    expect(JSON.stringify([parent, child])).toBe(snapshot);
    expect(hydrateCategoryTree([{ ...parent, monthlyBudgetCapCents: 0 }, child])[0]!.totalBudgetCapCents).toBe(200);
  });

  it("a parent cap alone rolls up when children carry none", () => {
    const parent = node({ name: "Solo Cap", monthlyBudgetCapCents: 12_345 });
    const child = node({ name: "Kid", parentId: parent.id, orderIndex: 0 });
    const roots = hydrateCategoryTree([child, parent]);
    expect(byName(roots, "Solo Cap").totalBudgetCapCents).toBe(12_345);
    expect(byName(roots, "Kid").totalBudgetCapCents).toBe(0);
  });

  it("nodes with no caps anywhere roll up to zero (no-budget context)", () => {
    const lonely = node({ name: "Fun" });
    const roots = hydrateCategoryTree([lonely]);
    expect(roots[0]!.totalBudgetCapCents).toBe(0);
    expect(roots[0]!.totalMonthlySpentCents).toBe(0);
  });

  it("omitting the spend map defaults every totalMonthlySpentCents to 0", () => {
    const roots = hydrateCategoryTree(goldenForest());
    expect(byName(roots, "Food & Dining").totalMonthlySpentCents).toBe(0);
  });

  it("paths, depth and shape match the manual expectation", () => {
    const { roots } = hydrateGolden();
    const food = byName(roots, "Food & Dining");
    expect(food.depth).toBe(0);
    expect(food.path).toBe("Food & Dining");
    expect(food.children.map((c) => c.name)).toEqual([
      "Cafes & Coffee",
      "Groceries",
    ]); // orderIndex 0 before 1 despite shuffled input
    const cafes = food.children[0]!;
    expect(cafes.depth).toBe(1);
    expect(cafes.path).toBe("Food & Dining > Cafes & Coffee");
    const espresso = cafes.children[0]!;
    expect(espresso.depth).toBe(2);
    expect(espresso.path).toBe("Food & Dining > Cafes & Coffee > Espresso Bars");
  });
});

describe("hydrateCategoryTree — structural safety", () => {
  it("orphaned nodes (missing/tombstoned parent) degrade to roots", () => {
    const orphan = node({ name: "Orphan", parentId: "f0000000-0000-4000-8000-000000000000" });
    const roots = hydrateCategoryTree([orphan]);
    expect(roots).toHaveLength(1);
    expect(roots[0]!.name).toBe("Orphan");
    expect(roots[0]!.path).toBe("Orphan");
    expect(roots[0]!.depth).toBe(0);
  });

  it("self-parent throws the typed cycle error (smallest loop)", () => {
    const selfy = node({ name: "Selfy" });
    selfy.parentId = selfy.id;
    expect(() => hydrateCategoryTree([selfy])).toThrowError(
      CategoryTreeCycleError
    );
  });

  it("mutual cycles unreachable from any root are detected (A→B→A)", () => {
    const a = node({ name: "A" });
    const b = node({ name: "B", parentId: a.id });
    a.parentId = b.id; // close the loop below the root level
    expect(() => hydrateCategoryTree([a, b])).toThrowError(
      /unreachable from any root/
    );
  });

  it("cycle mixed into an otherwise healthy forest still throws", () => {
    const healthy = node({ name: "Healthy" });
    const a = node({ name: "A", orderIndex: 1 });
    const b = node({ name: "B", parentId: a.id, orderIndex: 1 });
    a.parentId = b.id;
    expect(() => hydrateCategoryTree([healthy, a, b])).toThrowError(
      CategoryTreeCycleError
    );
  });
});

describe("hydrateCategoryTree — determinism", () => {
  it("identical inputs in any order yield identical trees", () => {
    const nodes = goldenForest();
    const spend = spendMapFor(nodes);
    const forward = hydrateCategoryTree(nodes, spend);
    const shuffled = hydrateCategoryTree([...nodes].reverse(), spend);
    expect(JSON.stringify(shuffled)).toBe(JSON.stringify(forward));
  });

  it("sibling ties break on createdAt then id (total order)", () => {
    const parent = node({ name: "P" });
    const late = node({
      name: "Late",
      parentId: parent.id,
      createdAt: "2026-08-02T00:00:00.000Z",
    });
    const early = node({
      name: "Early",
      parentId: parent.id,
      createdAt: "2026-08-01T00:00:00.000Z",
    });
    const tiedA = node({
      name: "Tied-A",
      parentId: parent.id,
      createdAt: early.createdAt,
    });
    const roots = hydrateCategoryTree([parent, late, early, tiedA]);
    // same orderIndex+createdAt → id ascending: ...000001 (Early) < ...000003 (Tied-A)
    expect(roots[0]!.children.map((c) => c.name)).toEqual([
      "Early",
      "Tied-A",
      "Late",
    ]);
  });
});

describe("flattenCategoryTree / collectSubtreeIds", () => {
  it("flattens pre-order (parents before children, sibling order kept)", () => {
    const flat = flattenCategoryTree(hydrateGolden().roots);
    expect(flat.map((n) => n.name)).toEqual([
      "Food & Dining",
      "Cafes & Coffee",
      "Espresso Bars",
      "Groceries",
      "Transport",
      "Fuel",
    ]);
  });

  it("collectSubtreeIds returns descendants exclusive of the node itself", () => {
    const { roots } = hydrateGolden();
    expect(collectSubtreeIds(byName(roots, "Food & Dining")).size).toBe(3);
    expect(collectSubtreeIds(byName(roots, "Espresso Bars")).size).toBe(0);
  });
});

describe("perf micro-test — 100-node synthetic forest (S04-T01 gate)", () => {
  it("full rehydration completes within one frame budget (<16 ms)", () => {
    const roots = Array.from({ length: 10 }, (_, r) =>
      node({ name: `Root ${r}`, orderIndex: r })
    );
    const nodes = [...roots];
    for (const root of roots) {
      for (let c = 0; c < 3; c++) {
        const mid = node({
          name: `${root.name} mid ${c}`,
          parentId: root.id,
          orderIndex: c,
          monthlyBudgetCapCents: 1_000 + c,
        });
        nodes.push(mid);
        for (let l = 0; l < 2; l++) {
          nodes.push(
            node({
              name: `${mid.name} leaf ${l}`,
              parentId: mid.id,
              orderIndex: l,
            })
          );
        }
      }
    }
    expect(nodes).toHaveLength(100);

    const spend = new Map(nodes.map((n) => [n.id, (n.name.length * 137) % 999]));

    // warm-up (JIT), then measure a cold-consumer-shaped single pass
    hydrateCategoryTree(nodes, spend);
    const startedAt = performance.now();
    const tree = hydrateCategoryTree(nodes, spend);
    const elapsedMs = performance.now() - startedAt;

    console.info(
      `[S04-T01 perf] hydrateCategoryTree × 100 nodes: ${elapsedMs.toFixed(3)} ms (budget 16 ms)`
    );
    expect(flattenCategoryTree(tree)).toHaveLength(100);
    expect(elapsedMs).toBeLessThan(16);
  });
});
