import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { MoveCategorySheet } from "@/components/categories/MoveCategorySheet";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { useCategoryForest } from "@/hooks/useCategoryTree";
import { resetDatabaseForTests } from "./DexieDatabase";
import { DexieRepository } from "./DexieRepository";

/**
 * S04-T07 verification against the REAL repository: the UI's option list
 * mirrors the cycle guard (self/descendants never offered), sibling
 * reorders land densely reindexed, cross-parent moves rewrite paths, and
 * T01 rollups stay exact immediately after any move.
 */

let repo: DexieRepository;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
});

async function seedTwoRootsWithSpend() {
  const food = await repo.addCategoryNode({
    name: "Food",
    icon: "utensils",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 0,
  });
  const transport = await repo.addCategoryNode({
    name: "Transport",
    icon: "car",
    colorHex: "#007AFF",
    parentId: null,
    orderIndex: 1,
  });
  const cafes = await repo.addCategoryNode({
    name: "Cafes",
    icon: "coffee",
    colorHex: "#30B0C7",
    parentId: food.id,
    orderIndex: 0,
  });
  await repo.addCategoryNode({
    name: "Groceries",
    icon: "shopping-cart",
    colorHex: "#34C759",
    parentId: food.id,
    orderIndex: 1,
  });
  await repo.addTransaction({
    amountCents: 4_200,
    type: "expense",
    date: "2026-08-05",
    categoryId: cafes.id,
    isRecurring: false,
  });
  return { foodId: food.id, transportId: transport.id, cafesId: cafes.id };
}

function Harness({ targetId }: { targetId: string }) {
  const forest = useCategoryForest();
  if (!forest) return null;
  const node = forest.byId.get(targetId);
  if (!node) return <div data-testid="target-gone" />;
  return (
    <MoveCategorySheet
      item={node}
      flatNodes={forest.flat}
      onClose={() => undefined}
    />
  );
}

async function renderFor(targetId: string) {
  render(
    <StorageProvider repository={repo}>
      <Harness targetId={targetId} />
    </StorageProvider>
  );
  await screen.findByTestId("move-sheet");
}

describe("MoveCategorySheet (S04-T07)", () => {
  it("never offers the mover itself or its own descendants as destinations", async () => {
    const { foodId } = await seedTwoRootsWithSpend();
    await renderFor(foodId);

    const options = Array.from(
      (screen.getByTestId("move-target") as HTMLSelectElement).options
    ).map((o) => o.textContent);

    // self excluded; its sub-categories (Cafes/Groceries) never listed
    expect(options).toEqual(["Top level (new group)", "Transport"]);
    expect(options?.some((t) => /Cafes|Groceries|Food/.test(t ?? ""))).toBe(
      false
    );
  });

  it("same-branch reorder persists dense indexes and refreshes the tree", async () => {
    const a = await repo.addCategoryNode({ name: "A", icon: "tag", colorHex: "#FF9500", parentId: null, orderIndex: 0 });
    const b = await repo.addCategoryNode({ name: "B", icon: "tag", colorHex: "#34C759", parentId: null, orderIndex: 1 });
    const c = await repo.addCategoryNode({ name: "C", icon: "tag", colorHex: "#007AFF", parentId: null, orderIndex: 2 });
    void a;
    void c;

    await renderFor(b.id);
    const user = userEvent.setup();

    await user.selectOptions(screen.getByTestId("move-target"), "Top level (new group)");
    await user.click(screen.getByTestId("position-down")); // position 1 → 0
    await user.click(screen.getByTestId("confirm-move"));

    await waitFor(async () => {
      const tree = await repo.getCategoryTree();
      expect(tree.map((r) => r.name)).toEqual(["B", "A", "C"]);
      expect(tree.map((r) => r.orderIndex)).toEqual([0, 1, 2]);
    });
  });

  it("cross-parent move updates paths and keeps rollups EXACT after the move", async () => {
    const { cafesId, transportId } = await seedTwoRootsWithSpend();
    await renderFor(cafesId);
    const user = userEvent.setup();

    await user.selectOptions(screen.getByTestId("move-target"), String(transportId));
    // default position is last slot (Transport currently childless → slot 0)
    await user.click(screen.getByTestId("confirm-move"));

    await waitFor(async () => {
      const tree = await repo.getCategoryTree("2026-08");
      const transport = tree.find((r) => r.id === transportId)!;
      const cafes = transport.children.find((c) => c.name === "Cafes");
      expect(cafes?.path).toBe("Transport > Cafes");
      // S04-T01 invariants re-run as integration: rollups survive the move
      expect(cafes?.totalMonthlySpentCents).toBe(4_200);
      expect(transport.totalMonthlySpentCents).toBe(4_200);
    });

    // source scope densely reindexed: Food's remaining child sits at 0
    const nodes = await repo.getAllCategoryNodes();
    const foodKids = nodes
      .filter((n) => n.parentId !== null && n.name === "Groceries")
      .map((n) => n.orderIndex);
    expect(foodKids).toEqual([0]);
  });
});
