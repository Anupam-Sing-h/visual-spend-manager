import { beforeEach, describe, expect, it } from "vitest";
import type { CategoryNode } from "@/types/models";
import {
  CategoryCycleError,
  CategoryInUseError,
  DexieRepository,
  DuplicateCategoryError,
  RecordNotFoundError,
  RepositoryError,
} from "@/services/storage/DexieRepository";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";

let repo: DexieRepository;

const rootInput = {
  name: "Food & Dining",
  icon: "utensils",
  colorHex: "#7CE3B5",
  parentId: null,
  orderIndex: 0,
};

const childInput = {
  name: "Cafes & Coffee",
  icon: "coffee",
  colorHex: "#00AAFF",
  parentId: "", // replaced per-test with the created parent id
  orderIndex: 0,
};

async function addRoot(overrides: Partial<CategoryNode> = {}) {
  return repo.addCategoryNode({ ...rootInput, ...overrides });
}

async function addChild(
  parentId: string,
  overrides: Partial<CategoryNode> = {}
) {
  return repo.addCategoryNode({ ...childInput, ...overrides, parentId });
}

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
});

describe("category CRUD (PRD FR-CAT-01)", () => {
  it("add stamps base fields; getAllCategoryNodes lists non-deleted only", async () => {
    const root = await addRoot();
    expect(root.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(root.version).toBe(1);
    expect(root.isDeleted).toBe(false);

    const all = await repo.getAllCategoryNodes();
    expect(all).toHaveLength(1);
  });

  it("rejects duplicate names within the same parent scope (case-insensitive)", async () => {
    await addRoot({ name: "Food & Dining" });
    await expect(addRoot({ name: "food & dining" })).rejects.toBeInstanceOf(
      DuplicateCategoryError
    );
  });

  it("allows identical names under DIFFERENT parents", async () => {
    const a = await addRoot({ name: "Parent A" });
    const b = await addRoot({ name: "Parent B", orderIndex: 1 });
    await addChild(a.id, { name: "Groceries" });
    await addChild(b.id, { name: "Groceries" });
    expect(await repo.getAllCategoryNodes()).toHaveLength(4);
  });

  it("rejects unknown parents and contract-breaking payloads", async () => {
    await expect(
      addRoot({ parentId: "3f2504e0-4f89-11d3-9a0c-0305e82c3301" })
    ).rejects.toBeInstanceOf(RecordNotFoundError);
    await expect(addRoot({ colorHex: "green" })).rejects.toThrowError(
      /colorHex/
    );
  });

  it("update merges fields and bumps version; rename collisions blocked", async () => {
    const a = await addRoot();
    const updated = await repo.updateCategoryNode(a.id, {
      monthlyBudgetCapCents: 40000,
      isArchived: false,
    });
    expect(updated.monthlyBudgetCapCents).toBe(40000);
    expect(updated.version).toBe(2);

    await addRoot({ name: "Transport", orderIndex: 1 });
    await expect(
      repo.updateCategoryNode(a.id, { name: "transport" })
    ).rejects.toBeInstanceOf(DuplicateCategoryError);

    // renaming to your own current name is fine
    await expect(
      repo.updateCategoryNode(a.id, { name: "Food & Dining" })
    ).resolves.toBeTruthy();
  });

  it("structural moves are refused through updateCategoryNode", async () => {
    const parent = await addRoot();
    const other = await addRoot({ name: "Other", orderIndex: 1 });
    await expect(
      repo.updateCategoryNode(parent.id, { parentId: other.id })
    ).rejects.toBeInstanceOf(RepositoryError);
  });
});

describe("reparent integrity (PRD FR-CAT-02)", () => {
  it("reparent into own subtree rejected with typed cycle error", async () => {
    const food = await addRoot();
    const cafes = await addChild(food.id, { name: "Cafes & Coffee" });
    const espresso = await addChild(cafes.id, { name: "Espresso Bars" });

    // every attempt targets a node inside the mover's own subtree
    for (const [moverId, targetId] of [
      [food.id, cafes.id],
      [cafes.id, espresso.id],
      [espresso.id, espresso.id], // moving into itself
    ]) {
      await expect(
        repo.reparentCategoryNode(moverId, targetId, 0)
      ).rejects.toBeInstanceOf(CategoryCycleError);
    }

    // graph untouched by the failed attempts
    expect(await repo.getAllCategoryNodes()).toHaveLength(3);
  });

  it("valid reparent densely reindexes BOTH scopes (0..n-1, no gaps/dupes)", async () => {
    const food = await addRoot(); // Food & Dining
    const transport = await addRoot({ name: "Transport", orderIndex: 1 });
    await addRoot({ name: "Fun", orderIndex: 2 });
    const c1 = await addChild(food.id, { name: "Cafes" });
    await addChild(food.id, { name: "Restaurants", orderIndex: 1 });
    await addChild(food.id, { name: "Bakeries", orderIndex: 2 });

    // move Cafes from Food to Transport at position 1 (after Bus)
    await addChild(transport.id, { name: "Bus" });
    await repo.reparentCategoryNode(c1.id, transport.id, 1);

    const nodes = await repo.getAllCategoryNodes();
    const byParent = (parentId: string | null) =>
      nodes
        .filter((n) => n.parentId === parentId)
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((n) => ({ name: n.name, orderIndex: n.orderIndex }));

    // abandoned scope reindexed densely: Bakeries closed the gap
    expect(byParent(food.id)).toEqual([
      { name: "Restaurants", orderIndex: 0 },
      { name: "Bakeries", orderIndex: 1 },
    ]);

    expect(byParent(transport.id)).toEqual([
      { name: "Bus", orderIndex: 0 },
      { name: "Cafes", orderIndex: 1 },
    ]);

    expect(byParent(null)).toEqual([
      { name: "Food & Dining", orderIndex: 0 },
      { name: "Transport", orderIndex: 1 },
      { name: "Fun", orderIndex: 2 },
    ]);

    const cafes = nodes.find((n) => n.id === c1.id)!;
    expect(cafes.parentId).toBe(transport.id);
    expect(cafes.orderIndex).toBe(1);
  });

  it("same-parent reparent performs a pure reorder", async () => {
    const food = await addRoot();
    const a = await addChild(food.id, { name: "A" });
    const b = await addChild(food.id, { name: "B", orderIndex: 1 });
    const c = await addChild(food.id, { name: "C", orderIndex: 2 });

    await repo.reparentCategoryNode(c.id, food.id, 0);

    const nodes = await repo.getAllCategoryNodes();
    const ordered = nodes
      .filter((n) => n.parentId === food.id)
      .sort((x, y) => x.orderIndex - y.orderIndex)
      .map((n) => n.id);
    expect(ordered).toEqual([c.id, a.id, b.id]);
    expect(ordered.map((_, i) => i)).toEqual([0, 1, 2]);
  });

  it("property: graph stays acyclic + sibling indexes stay dense across 200 random ops", async () => {
    // mulberry32 seeded PRNG — deterministic run-to-run
    let seedState = 0x2f6e2b1;
    const random = (): number => {
      seedState |= 0;
      seedState = (seedState + 0x6d2b79f5) | 0;
      let t = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const pick = <T>(arr: T[]): T => arr[Math.floor(random() * arr.length)]!;

    const roots = [await addRoot()];
    let opsSinceFlush = 0;

    // adds APPEND (UI contract): next index == current sibling count so the
    // density invariant is preserved between structural ops
    const nextIndexOf = async (parentId: string | null): Promise<number> => {
      const all = await repo.getAllCategoryNodes();
      return all.filter((n) => n.parentId === parentId).length;
    };

    const assertAcyclicAndDense = async (): Promise<void> => {
      const nodes = new Map(
        (await repo.getAllCategoryNodes()).map((n) => [n.id, n])
      );
      // acyclicity via iterative DFS coloring
      const state = new Map<string, 1 | 2>();
      const visit = async (id: string): Promise<void> => {
        const mark = state.get(id);
        if (mark === 1) throw new Error("cycle detected");
        if (mark === 2) return;
        state.set(id, 1);
        const node = nodes.get(id);
        if (node?.parentId) {
          if (!nodes.has(node.parentId))
            throw new Error("dangling parent reference");
          await visit(node.parentId);
        }
        state.set(id, 2);
      };
      for (const id of nodes.keys()) await visit(id);

      // density per parent scope
      const scopes = new Map<string, number[]>();
      for (const node of nodes.values()) {
        const key = node.parentId ?? "<root>";
        scopes.set(key, [...(scopes.get(key) ?? []), node.orderIndex]);
      }
      for (const [, indexes] of scopes) {
        indexes.sort((a, b) => a - b);
        expect(indexes).toEqual([...indexes.keys()]);
      }
    };

    for (let op = 0; op < 200; op++) {
      const roll = random();
      if (roll < 0.35 || roots.length === 0) {
        const node = await addRoot({
          name: `R${op}-${Date.now()}`,
          orderIndex: await nextIndexOf(null),
        });
        roots.push(node);
      } else if (roll < 0.55) {
        const parent = pick(roots);
        try {
          await addChild(parent.id, {
            name: `C${op}-${Date.now()}`,
            orderIndex: await nextIndexOf(parent.id),
          });
        } catch (error) {
          if (!(error instanceof DuplicateCategoryError)) throw error;
        }
      } else {
        const all = await repo.getAllCategoryNodes();
        if (all.length >= 2) {
          const mover = pick(all);
          const others = all.filter((n) => n.id !== mover.id);
          const target = random() < 0.4 ? null : pick(others).id;
          try {
            await repo.reparentCategoryNode(
              mover.id,
              target,
              Math.floor(random() * 4)
            );
          } catch (error) {
            // cycle rejections are the EXPECTED guard firing — anything
            // else must fail the property
            if (!(error instanceof CategoryCycleError)) throw error;
          }
        }
      }

      if (++opsSinceFlush >= 10) {
        opsSinceFlush = 0;
        await assertAcyclicAndDense();
      }
    }

    await assertAcyclicAndDense();
  }, 30000);
});

describe("delete-guard (PRD FR-CAT-04)", () => {
  it("blocked while transactions reference the node — error names the count", async () => {
    const food = await addRoot();
    await repo.addTransaction({
      amountCents: 1200,
      type: "expense",
      date: "2026-08-20",
      categoryId: food.id,
      isRecurring: false,
    });
    await repo.addTransaction({
      amountCents: 900,
      type: "expense",
      date: "2026-08-21",
      categoryId: food.id,
      isRecurring: false,
    });

    try {
      await repo.deleteCategoryNode(food.id);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(CategoryInUseError);
      expect((error as CategoryInUseError).blockers).toBe(2);
      expect((error as Error).message).toContain("2");
    }

    expect(await repo.getAllCategoryNodes()).toHaveLength(1);
  });

  it("succeeds after reassignment; soft tombstone keeps history recoverable", async () => {
    const food = await addRoot();
    const tx = await repo.addTransaction({
      amountCents: 1200,
      type: "expense",
      date: "2026-08-20",
      categoryId: food.id,
      isRecurring: false,
    });
    const elsewhere = await addRoot({ name: "Misc", orderIndex: 1 });

    await repo.updateTransaction(tx.id, { categoryId: elsewhere.id });
    await repo.deleteCategoryNode(food.id);

    expect(await repo.getAllCategoryNodes()).toHaveLength(1);

    // tombstoned row still resident in raw table
    const { getDatabase } = await import("@/services/storage/DexieDatabase");
    const raw = await getDatabase().categories.toArray();
    const tombstones = raw.filter((r) => r.isDeleted);
    expect(tombstones).toHaveLength(1);
  });

  it("blocked while active children exist (tree-integrity guard)", async () => {
    const food = await addRoot();
    await addChild(food.id);
    await expect(repo.deleteCategoryNode(food.id)).rejects.toBeInstanceOf(
      CategoryInUseError
    );
  });
});

describe("category tree + bottom-up rollups (TECH §8.3)", () => {
  it("hydrates depth/path and rolls spend & budget caps up post-order", async () => {
    const food = await addRoot({ monthlyBudgetCapCents: 100000 });
    const cafes = await addChild(food.id, { monthlyBudgetCapCents: 30000 });
    const groceries = await addChild(food.id, {
      name: "Groceries",
      orderIndex: 1,
    });
    const transport = await addRoot({
      name: "Transport",
      orderIndex: 1,
      monthlyBudgetCapCents: 50000,
    });

    const spend = async (
      categoryId: string,
      amountCents: number,
      date = "2026-08-10"
    ) =>
      repo.addTransaction({
        amountCents,
        type: "expense",
        date,
        categoryId,
        isRecurring: false,
      });

    await spend(cafes.id, 1200);
    await spend(groceries.id, 3000);
    await spend(food.id, 500); // direct parent-level spend
    await spend(transport.id, 700);
    await spend(cafes.id, 9999, "2026-07-01"); // outside month — ignored
    await repo.addTransaction({
      amountCents: 4242,
      type: "income",
      date: "2026-08-11",
      categoryId: cafes.id,
      isRecurring: false,
    }); // income never counts as spend

    const tree = await repo.getCategoryTree("2026-08");
    expect(tree).toHaveLength(2);

    const foodItem = tree.find((n) => n.id === food.id)!;
    expect(foodItem.depth).toBe(0);
    expect(foodItem.path).toBe("Food & Dining");
    expect(foodItem.totalMonthlySpentCents).toBe(1200 + 3000 + 500);
    expect(foodItem.totalBudgetCapCents).toBe(100000);

    const cafesItem = foodItem.children.find((c) => c.id === cafes.id)!;
    expect(cafesItem.depth).toBe(1);
    expect(cafesItem.path).toBe("Food & Dining > Cafes & Coffee");
    expect(cafesItem.totalMonthlySpentCents).toBe(1200);
    expect(cafesItem.children).toEqual([]);

    const transportItem = tree.find((n) => n.id === transport.id)!;
    expect(transportItem.totalMonthlySpentCents).toBe(700);
  });

  it("without monthYear caps roll up but spend stays zeroed", async () => {
    const food = await addRoot({ monthlyBudgetCapCents: 80000 });
    await addChild(food.id, { monthlyBudgetCapCents: 20000 });
    const tree = await repo.getCategoryTree();
    expect(tree[0]!.totalBudgetCapCents).toBe(80000);
    expect(tree[0]!.totalMonthlySpentCents).toBe(0);
  });

  it("normalizes a legacy zero own target on the next category write", async () => {
    const food = await addRoot({ monthlyBudgetCapCents: 0 });
    await repo.updateCategoryNode(food.id, { name: "Updated food" });
    const saved = (await repo.getAllCategoryNodes()).find((node) => node.id === food.id)!;
    expect(saved.monthlyBudgetCapCents).toBeUndefined();
  });

  it("tombstoned transactions are excluded from rollups", async () => {
    const food = await addRoot();
    const tx = await repo.addTransaction({
      amountCents: 6000,
      type: "expense",
      date: "2026-08-05",
      categoryId: food.id,
      isRecurring: false,
    });
    await repo.deleteTransaction(tx.id);
    const tree = await repo.getCategoryTree("2026-08");
    expect(tree[0]!.totalMonthlySpentCents).toBe(0);
  });

  it("leaf shortcuts exclude parents AND archived leaves", async () => {
    const food = await addRoot();
    await addChild(food.id);
    const transport = await addRoot({ name: "Transport", orderIndex: 1 });
    await addChild(transport.id, {
      name: "Taxi",
      orderIndex: 0,
      isArchived: true,
    });

    const leaves = await repo.getLeafCategoryShortcuts(6);
    expect(leaves.map((l) => l.name)).toEqual(["Cafes & Coffee"]);

    const capped = await repo.getLeafCategoryShortcuts(0);
    expect(capped).toHaveLength(0);
  });

  it("§8.4 wiring: usage ranks leaves above fresher-but-unused ones", async () => {
    const staleLeaf = await addRoot({ name: "Stale" });
    const hotLeaf = await addRoot({ name: "Hot", orderIndex: 1 });

    // heavy recent usage on Hot; Stale untouched
    for (let i = 1; i <= 5; i++) {
      await repo.addTransaction({
        amountCents: 900,
        type: "expense",
        date: `2026-08-2${i}`,
        categoryId: hotLeaf.id,
        isRecurring: false,
      });
    }

    const ranked = await repo.getLeafCategoryShortcuts(6);
    expect(ranked.map((l) => l.id)).toEqual([hotLeaf.id, staleLeaf.id]);
    void staleLeaf;
  });
});

describe("archive semantics (PRD FR-CAT-03)", () => {
  it("archiving hides nothing from historical queries", async () => {
    const food = await addRoot();
    await repo.addTransaction({
      amountCents: 5000,
      type: "expense",
      date: "2026-07-04",
      categoryId: food.id,
      isRecurring: false,
    });

    const archived = await repo.updateCategoryNode(food.id, {
      isArchived: true,
    });
    expect(archived.isArchived).toBe(true);

    // archived nodes remain listed (pickers filter later), history intact
    expect(await repo.getAllCategoryNodes()).toHaveLength(1);
    const july = await repo.getTransactionsByMonth("2026-07");
    expect(july).toHaveLength(1);
    expect(july[0]!.amountCents).toBe(5000);

    // leaf-shortcut pool excludes archived leaves
    expect(await repo.getLeafCategoryShortcuts()).toHaveLength(0);
  });
});
