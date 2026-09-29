import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { LinearTreeGraph, MIN_FIT_SCALE } from "./LinearTreeGraph";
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

describe("LinearTreeGraph (S04-T05, folded-first horizontal)", () => {
  it("starts folded: parents visible, children pruned until expanded", async () => {
    renderGraph();

    // Calm parent column on entry — no 25-node wall. The toggle stays
    // reachable so each parent unfolds on demand.
    await screen.findByTestId("tree-node-Food");
    expect(screen.getByTestId("tree-node-Transport")).toBeInTheDocument();
    expect(screen.queryByTestId("tree-node-Cafes")).not.toBeInTheDocument();
    expect(screen.getByTestId("tree-toggle-Food")).toHaveAttribute(
      "aria-label",
      "Expand Food"
    );
  });

  it("renders every visible node with the required accessible name format", async () => {
    renderGraph();
    const user = userEvent.setup();

    await user.click(await screen.findByTestId("tree-toggle-Food"));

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

  it("expanding a parent reveals its subtree; collapsing prunes it again", async () => {
    renderGraph();
    const user = userEvent.setup();

    // Folded-first: children absent until the user unfolds.
    await screen.findByTestId("tree-node-Food");
    expect(screen.queryByTestId("tree-node-Cafes")).not.toBeInTheDocument();

    await user.click(screen.getByTestId("tree-toggle-Food"));
    await waitFor(() =>
      expect(screen.getByTestId("tree-node-Cafes")).toBeInTheDocument()
    );
    // Both child edges render (Food → Cafes, Food → Groceries).
    expect(
      document.body.querySelectorAll('[data-testid^="branch-"]').length
    ).toBe(2);

    await user.click(screen.getByTestId("tree-toggle-Food"));
    expect(screen.queryByTestId("tree-node-Cafes")).not.toBeInTheDocument();
    expect(
      document.body.querySelectorAll('[data-testid^="branch-"]').length
    ).toBe(0);
  });

  it("reset view refolds every branch", async () => {
    renderGraph();
    const user = userEvent.setup();

    await user.click(await screen.findByTestId("tree-toggle-Food"));
    await waitFor(() =>
      expect(screen.getByTestId("tree-node-Cafes")).toBeInTheDocument()
    );

    await user.click(screen.getByTestId("zoom-reset"));
    expect(screen.queryByTestId("tree-node-Cafes")).not.toBeInTheDocument();
    expect(screen.getByTestId("tree-node-Food")).toBeInTheDocument();
  });

  it("selecting a node lights its lineage, leaving siblings hairline", async () => {
    const fx = renderGraph();
    const user = userEvent.setup();

    const foodId = fx.flat.find((n) => n.name === "Food")!.id;
    const cafesId = fx.flat.find((n) => n.name === "Cafes")!.id;
    const groceriesId = fx.flat.find((n) => n.name === "Groceries")!.id;

    await user.click(await screen.findByTestId("tree-toggle-Food"));
    await user.click(await screen.findByTestId("tree-node-Cafes"));

    const own = await screen.findByTestId(`branch-${foodId}->${cafesId}`);
    expect(own.getAttribute("stroke")).toBe("var(--accent-primary)");
    const sibling = screen.getByTestId(`branch-${foodId}->${groceriesId}`);
    expect(sibling.getAttribute("stroke")).toBe("var(--hairline)");
  });

  it("canvas exposes the horizontal tree orientation", async () => {
    renderGraph();

    const canvas = await screen.findByTestId("tree-canvas");
    expect(canvas).toHaveAttribute("aria-orientation", "horizontal");
  });

  it("fit-to-width never shrinks below MIN_FIT_SCALE and publishes --tree-scale", async () => {
    // Narrow canvas stub: the folded column is 180 layout px, so a 50px
    // measurement would fit at ~0.23× without the floor — the floor must
    // hold it at MIN_FIT_SCALE.
    const original = globalThis.ResizeObserver;
    class NarrowRO {
      constructor(private cb: ResizeObserverCallback) {}
      observe(): void {
        this.cb(
          [{ contentRect: { width: 50 } } as ResizeObserverEntry],
          this as unknown as ResizeObserver
        );
      }
      unobserve(): void {}
      disconnect(): void {}
    }
    globalThis.ResizeObserver = NarrowRO as unknown as typeof ResizeObserver;
    try {
      renderGraph();
      const canvas = await screen.findByTestId("tree-canvas");
      const panLayer = canvas.firstElementChild as HTMLElement;
      await waitFor(() =>
        expect(panLayer.style.transform).toContain(`scale(${MIN_FIT_SCALE})`)
      );
      expect(panLayer.style.getPropertyValue("--tree-scale")).toBe(
        String(MIN_FIT_SCALE)
      );
    } finally {
      globalThis.ResizeObserver = original;
    }
  });

  it("node + toggle buttons carry the scale-compensated ≥44pt hit zone", async () => {
    renderGraph();
    const node = await screen.findByTestId("tree-node-Food");
    const toggle = screen.getByTestId("tree-toggle-Food");
    for (const el of [node, toggle]) {
      expect(el.className).toMatch(/\brelative\b/);
      expect(el.className).toContain("calc(44px/var(--tree-scale,1))");
    }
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
