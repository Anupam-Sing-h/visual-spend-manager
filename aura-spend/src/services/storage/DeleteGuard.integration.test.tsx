import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { DeleteGuardSheet } from "@/components/categories/DeleteGuardSheet";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { resetDatabaseForTests } from "./DexieDatabase";
import { DexieRepository } from "./DexieRepository";
import { useCategoryForest } from "@/hooks/useCategoryTree";

/**
 * S04-T04 verification — guided lifecycle against the REAL Dexie engine
 * (fake-indexeddb): separate blocker classes, bulk reassignment with zero
 * orphans, child-resolution paths, archive-subtree escape hatch, and the
 * archived-visibility contract across pickers vs reports.
 */

let repo: DexieRepository;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
});

async function seedTaxonomyWithSpend() {
  const food = await repo.addCategoryNode({
    name: "Food & Dining",
    icon: "utensils",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 0,
    monthlyBudgetCapCents: 100_000,
  });
  const cafes = await repo.addCategoryNode({
    name: "Cafes & Coffee",
    icon: "coffee",
    colorHex: "#30B0C7",
    parentId: food.id,
    orderIndex: 0,
    monthlyBudgetCapCents: 5_000,
  });
  const groceries = await repo.addCategoryNode({
    name: "Groceries",
    icon: "shopping-cart",
    colorHex: "#34C759",
    parentId: food.id,
    orderIndex: 1,
    monthlyBudgetCapCents: 60_000,
  });
  await repo.addTransaction({
    amountCents: 650,
    type: "expense",
    date: "2026-08-03",
    categoryId: cafes.id,
    isRecurring: false,
  });
  await repo.addTransaction({
    amountCents: 2_500,
    type: "expense",
    date: "2026-08-08",
    categoryId: cafes.id,
    isRecurring: false,
  });
  return { foodId: food.id, cafesId: cafes.id, groceriesId: groceries.id };
}

/** Production-shaped reactive host: the sheet always sees the LIVE forest. */
function Harness({
  targetId,
  onClose = () => undefined,
}: {
  targetId: string;
  onClose?: () => void;
}) {
  const forest = useCategoryForest("2026-08");
  if (!forest) return null;
  const node = forest.byId.get(targetId);
  if (!node) return <div data-testid="target-gone" />;
  return (
    <DeleteGuardSheet
      node={node}
      flatNodes={forest.flat}
      onClose={onClose}
      onDeleted={() => undefined}
    />
  );
}

function renderHarness(targetId: string) {
  return render(
    <StorageProvider repository={repo}>
      <Harness targetId={targetId} />
    </StorageProvider>
  );
}

describe("DeleteGuardSheet guided flow (S04-T04)", () => {
  it("shows exact transaction count; reassignment leaves zero orphans", async () => {
    const { cafesId, groceriesId } = await seedTaxonomyWithSpend();
    const user = userEvent.setup();
    renderHarness(cafesId);

    const txBlocker = await screen.findByTestId("blocker-transactions");
    // poll the VALUE, not just presence — counts render 0 until the live
    // reference query settles
    await waitFor(() =>
      expect(txBlocker).toHaveAttribute("data-count", "2")
    );
    await waitFor(() =>
      expect(screen.getByTestId("blocker-children")).toHaveAttribute(
        "data-count",
        "0"
      )
    );

    await user.click(screen.getByText("Reassign transactions…"));
    await user.selectOptions(
      screen.getByTestId("reassign-target"),
      groceriesId
    );
    await user.click(screen.getByTestId("do-reassign"));

    // summary reflects the resolution live
    await waitFor(() =>
      expect(screen.getByTestId("blocker-transactions")).toHaveAttribute(
        "data-count",
        "0"
      )
    );
    await user.click(screen.getByTestId("to-confirm"));
    // hard-op contract: explicit confirm button, NO undo CONTROL offered
    expect(
      screen.queryByRole("button", { name: /undo/i })
    ).not.toBeInTheDocument();
    await user.click(screen.getByTestId("do-delete"));

    await waitFor(() =>
      expect(screen.getByTestId("target-gone")).toBeInTheDocument()
    );
    const nodes = await repo.getAllCategoryNodes();
    expect(nodes.find((n) => n.name === "Cafes & Coffee")).toBeUndefined();

    // ZERO-ORPHAN check: every transaction lands on an existing category
    const all = await repo.getTransactionsByMonth("2026-08");
    const ids = new Set(nodes.map((n) => n.id));
    expect(all.length).toBeGreaterThan(0);
    for (const t of all) expect(ids.has(t.categoryId)).toBe(true);
  });

  it("surfaces BOTH blocker classes separately and resolves children first", async () => {
    const { foodId } = await seedTaxonomyWithSpend();
    const user = userEvent.setup();
    renderHarness(foodId);

    // Guard semantics: transactions block the node they DIRECTLY reference.
    // The Café tx blocks Cafes — Food's own blockers are its two children.
    await waitFor(() =>
      expect(screen.getByTestId("blocker-transactions")).toHaveAttribute(
        "data-count",
        "0"
      )
    );
    await waitFor(() =>
      expect(screen.getByTestId("blocker-children")).toHaveAttribute(
        "data-count",
        "2"
      )
    );

    // child-resolution branch
    await user.click(screen.getByText("Move sub-categories…"));
    await user.selectOptions(
      screen.getByTestId("children-target"),
      "Top level (new group)"
    );
    await user.click(screen.getByTestId("do-move-children"));

    await waitFor(() =>
      expect(screen.getByTestId("blocker-children")).toHaveAttribute(
        "data-count",
        "0"
      )
    );
    // children became roots, dense-indexed
    const nodes = await repo.getAllCategoryNodes();
    const newRoots = nodes.filter((n) => n.parentId === null);
    expect(newRoots).toHaveLength(3);
    expect([...newRoots].sort((a, b) => a.orderIndex - b.orderIndex).map((n) => n.orderIndex)).toEqual([0, 1, 2]);
  });

  it("archive-subtree-instead archives everything and never deletes", async () => {
    const { foodId } = await seedTaxonomyWithSpend();
    let closed = false;
    const user = userEvent.setup();

    render(
      <StorageProvider repository={repo}>
        <Harness targetId={foodId} onClose={() => (closed = true)} />
      </StorageProvider>
    );

    await user.click(await screen.findByTestId("archive-instead"));
    await waitFor(() => expect(closed).toBe(true));

    const nodes = await repo.getAllCategoryNodes();
    expect(nodes.find((n) => n.id === foodId)?.isArchived).toBe(true);
    expect(
      nodes.filter((n) => n.parentId === foodId).every((n) => n.isArchived)
    ).toBe(true);
    // nothing was deleted
    expect(nodes.find((n) => n.id === foodId)).toBeDefined();
  });
});

describe("archive visibility contract (FR-CAT-03 · S04-T04)", () => {
  it("archived vanishes from quick-log chips yet historical rollups stay intact; unarchive restores", async () => {
    const { cafesId } = await seedTaxonomyWithSpend();

    // before: eligible chip leaf
    await expect(repo.getLeafCategoryShortcuts(6)).resolves.toContainEqual(
      expect.objectContaining({ id: cafesId })
    );

    await repo.updateCategoryNode(cafesId, { isArchived: true });

    const chips = await repo.getLeafCategoryShortcuts(6);
    expect(chips.find((c) => c.id === cafesId)).toBeUndefined();

    // historical reporting unchanged: tree still carries node + spend
    const tree = await repo.getCategoryTree("2026-08");
    const food = tree[0]!;
    const cafesInTree = food.children.find((c) => c.id === cafesId)!;
    expect(cafesInTree.totalMonthlySpentCents).toBe(3_150);

    // unarchive restores pickability
    await repo.updateCategoryNode(cafesId, { isArchived: false });
    await expect(repo.getLeafCategoryShortcuts(6)).resolves.toContainEqual(
      expect.objectContaining({ id: cafesId })
    );
  });

  it("repository refuses deletion while ANY referencing row exists (tombstones count)", async () => {
    const { cafesId } = await seedTaxonomyWithSpend();
    const txs = await repo.getTransactionsByMonth("2026-08");
    await repo.deleteTransaction(txs[0]!.id); // tombstone one

    // guard counts raw rows — guided sheet shows the same number
    await expect(repo.countCategoryTransactions(cafesId)).resolves.toBe(2);
    await expect(repo.deleteCategoryNode(cafesId)).rejects.toThrowError(
      /referenced by 2/
    );

    // full reassignment clears even tombstoned history → delete passes
    const nodes = await repo.getAllCategoryNodes();
    const groceries = nodes.find((n) => n.name === "Groceries")!;
    await expect(
      repo.reassignCategoryTransactions(cafesId, groceries.id)
    ).resolves.toBe(2);
    await expect(repo.countCategoryTransactions(cafesId)).resolves.toBe(0);
    await expect(repo.deleteCategoryNode(cafesId)).resolves.toBeUndefined();
  });
});
