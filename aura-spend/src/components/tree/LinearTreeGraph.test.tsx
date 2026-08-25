import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { LinearTreeGraph } from "./LinearTreeGraph";
import type { CategoryNode, CategoryTreeItem } from "@/types/models";
import {
  flattenCategoryTree,
  hydrateCategoryTree,
} from "@/utils/categoryTree";
import { StorageProvider } from "@/components/providers/StorageProvider";
import type { IExpenseRepository } from "@/services/storage/IExpenseRepository";

/**
 * S04-T05 verification: golden layout already proven in layout.test.ts;
 * this suite locks the interactive contract — exact T01 rollup parity in
 * the inspector, collapse pruning, accent lineage edges and ARIA naming.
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

function buildFixture(): {
  roots: CategoryTreeItem[];
  flat: CategoryTreeItem[];
  grandSpent: number;
} {
  const food = node({ name: "Food", monthlyBudgetCapCents: 100_000 });
  const cafes = node({ name: "Cafes", parentId: food.id, orderIndex: 0 });
  const groceries = node({ name: "Groceries", parentId: food.id, orderIndex: 1 });
  const transport = node({ name: "Transport", orderIndex: 1 });

  const spend = new Map<string, number>([
    [cafes.id, 6_200],
    [groceries.id, 3_800],
  ]);
  const roots = hydrateCategoryTree([food, cafes, groceries, transport], spend);
  return {
    roots,
    flat: flattenCategoryTree(roots),
    grandSpent: 10_000,
  };
}

function renderGraph() {
  const fx = buildFixture();
  // inspector touches useRepository — interface-typed no-op double suffices
  const repoDouble = {} as IExpenseRepository;
  render(
    <StorageProvider repository={repoDouble}>
      <LinearTreeGraph
        roots={fx.roots}
        currency="USD"
        grandSpentCents={fx.grandSpent}
      />
    </StorageProvider>
  );
  return fx;
}

beforeEach(() => {
  seq = 0;
});

describe("LinearTreeGraph (S04-T05)", () => {
  it("renders every visible node with the required accessible name format", async () => {
    renderGraph();

    const food = await screen.findByTestId("tree-node-Food");
    const treeitem = food.closest('[role="treeitem"]')!;
    expect(treeitem.getAttribute("aria-label")).toBe(
      "Food, 100% of monthly spend"
    );
    expect(treeitem.getAttribute("aria-level")).toBe("1");

    const cafes = screen.getByTestId("tree-node-Cafes").closest('[role="treeitem"]')!;
    expect(cafes.getAttribute("aria-label")).toBe("Cafes, 62% of monthly spend");

    const transport = screen
      .getByTestId("tree-node-Transport")
      .closest('[role="treeitem"]')!;
    expect(transport.getAttribute("aria-label")).toBe(
      "Transport, no spend this month"
    );
  });

  it("inspector shows rollups EXACTLY matching the hydrated forest values", async () => {
    const fx = renderGraph();
    const user = userEvent.setup();

    await user.click(await screen.findByTestId("tree-node-Food"));

    const sheet = screen.getByTestId("node-inspector");
    const foodItem = fx.flat.find((n) => n.name === "Food")!;
    expect(within(sheet).getByTestId("inspector-rollup")).toHaveTextContent(
      `$${(foodItem.totalMonthlySpentCents / 100).toFixed(2)}`
    );
    expect(
      within(sheet).getByTestId(`inspector-child-Groceries`)
    ).toHaveTextContent("$38.00");
    // breadcrumbs reconstruct the canonical path
    expect(within(sheet).getAllByText("Food").length).toBeGreaterThan(0);
  });

  it("collapsing a parent prunes its subtree; expanding restores it", async () => {
    renderGraph();
    const user = userEvent.setup();

    const statsBefore = await screen.findByTestId("tree-stats");
    expect(statsBefore).toHaveTextContent("4 shown");

    await user.click(await screen.findByTestId("tree-toggle-Food"));
    expect(screen.queryByTestId("tree-node-Cafes")).not.toBeInTheDocument();
    expect(screen.queryByTestId("branch-id-1->id-2")).not.toBeInTheDocument();
    expect(screen.getByTestId("tree-stats")).toHaveTextContent("2 shown");

    await user.click(screen.getByTestId("tree-toggle-Food"));
    await waitFor(() =>
      expect(screen.getByTestId("tree-node-Cafes")).toBeInTheDocument()
    );
  });

  it("selecting a node lights its own branch, leaving siblings hairline", async () => {
    const fx = renderGraph();
    const user = userEvent.setup();

    const foodId = fx.flat.find((n) => n.name === "Food")!.id;
    const cafesId = fx.flat.find((n) => n.name === "Cafes")!.id;
    const groceriesId = fx.flat.find((n) => n.name === "Groceries")!.id;

    await user.click(await screen.findByTestId("tree-node-Cafes"));

    const own = await screen.findByTestId(`branch-${foodId}->${cafesId}`);
    expect(own.getAttribute("stroke")).toBe("var(--accent-primary)");
    const sibling = screen.getByTestId(`branch-${foodId}->${groceriesId}`);
    expect(sibling.getAttribute("stroke")).toBe("var(--hairline)");
  });

  it("zoom controls expose labeled ≥44pt buttons with disabled bookends", async () => {
    renderGraph();
    expect((await screen.findByTestId("zoom-out")).className).toMatch(/w-11/);
    expect(screen.getByTestId("zoom-in")).toBeEnabled();
    expect(screen.getByRole("button", { name: "Zoom out" })).toBeEnabled();
    // single click of Zoom out reaches the floor and disables itself
    const user = userEvent.setup();
    await user.click(screen.getByTestId("zoom-out"));
    expect(screen.getByTestId("zoom-out")).toBeDisabled();
  });
});
