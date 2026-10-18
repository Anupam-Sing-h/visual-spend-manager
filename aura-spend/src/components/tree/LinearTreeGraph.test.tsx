import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LinearTreeGraph, MIN_FIT_SCALE, cascadeDelaysFor } from "./LinearTreeGraph";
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
    // CSS-only exit (P2-06): still mounted and inert first, then pruned —
    // never synchronous.
    expect(
      screen.getByTestId("tree-node-Cafes").closest('[role="treeitem"]')
    ).toHaveAttribute("data-state", "closing");
    await waitFor(() =>
      expect(screen.queryByTestId("tree-node-Cafes")).not.toBeInTheDocument()
    );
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
    await waitFor(() =>
      expect(screen.queryByTestId("tree-node-Cafes")).not.toBeInTheDocument()
    );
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
    // Narrow canvas stub: the folded column is 232 layout px (P2-06 stretch),
    // so a 50px measurement would fit at ~0.14× without the floor — the
    // floor must hold it at MIN_FIT_SCALE.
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
      const panLayer = canvas.querySelector(
        '[data-testid="tree-pan-layer"]'
      ) as HTMLElement;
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
    // P2-06 steps [0.5, 0.75, 1, 1.25, 1.5] default 0.75×: one click out to
    // the floor, four clicks in to the ceiling.
    const user = userEvent.setup();
    await user.click(screen.getByTestId("zoom-out"));
    expect(screen.getByTestId("zoom-out")).toBeDisabled();
    await user.click(screen.getByTestId("zoom-in"));
    await user.click(screen.getByTestId("zoom-in"));
    await user.click(screen.getByTestId("zoom-in"));
    await user.click(screen.getByTestId("zoom-in"));
    expect(screen.getByTestId("zoom-in")).toBeDisabled();
    // Reset restores the 0.75× default (index 1).
    await user.click(screen.getByTestId("zoom-reset"));
    expect(screen.getByTestId("zoom-out")).toBeEnabled();
    expect(screen.getByTestId("zoom-in")).toBeEnabled();
  });

  it("zoom stepper shows the live scale and taps back to default", async () => {
    renderGraph();
    const user = userEvent.setup();
    const percent = await screen.findByTestId("zoom-percent");
    expect(percent).toHaveTextContent("75%");

    await user.click(screen.getByTestId("zoom-in"));
    expect(percent).toHaveTextContent("100%");
    await user.click(percent);
    expect(percent).toHaveTextContent("75%");
    expect(screen.getByTestId("zoom-out")).toBeEnabled();
  });

  it("canvas starts minimized (300px + fade) and expands to full", async () => {
    renderGraph();
    const user = userEvent.setup();
    const canvas = await screen.findByTestId("tree-canvas");
    const toggle = screen.getByTestId("tree-canvas-toggle");

    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(canvas.style.height).toBe("300px");
    expect(screen.getByTestId("tree-canvas-fade")).toBeInTheDocument();
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(canvas.style.height).toBe("480px");
    expect(screen.queryByTestId("tree-canvas-fade")).not.toBeInTheDocument();
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(canvas.style.height).toBe("300px");
  });

  it("toolbar sticks so controls stay reachable on small screens", async () => {
    renderGraph();
    await screen.findByTestId("tree-canvas");
    expect(screen.getByTestId("tree-toolbar").className).toContain("sticky");
  });
});

describe("LinearTreeGraph folded cards (P2-06)", () => {
  it("folded parents stretch wide with count pill and ring (no bar)", async () => {
    renderGraph();
    await screen.findByTestId("tree-node-Food");

    const treeitem = screen
      .getByTestId("tree-node-Food")
      .closest('[role="treeitem"]') as HTMLElement;
    // Stretched past the legacy 156 stride; name truncates at the card edge.
    expect(treeitem.style.width).toBe("232px");
    // Count folds into the accessible name; the pill chip is visual only.
    expect(treeitem.getAttribute("aria-label")).toBe(
      "Food, 100% of monthly spend, 2 subcategories"
    );
    expect(screen.getByTestId("tree-count-Food")).toHaveTextContent("2 sub");
    // Health ring follows the category ladder (10% → under); the ring owns
    // budget health, so folded cards render no bar.
    expect(screen.getByTestId("tree-ring-Food")).toHaveAttribute(
      "data-band",
      "under"
    );
    expect(
      screen.queryByTestId("budget-bar-Food-folded")
    ).not.toBeInTheDocument();
    // Uncapped leaf: no ring, no bar, classic width.
    expect(screen.queryByTestId("tree-ring-Transport")).not.toBeInTheDocument();
    expect(
      screen
        .getByTestId("tree-node-Transport")
        .closest('[role="treeitem"]') as HTMLElement
    ).toHaveStyle({ width: "156px" });
  });

  it("expanded parents keep their width (never shrink on expand)", async () => {
    renderGraph();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("tree-toggle-Food"));

    const treeitem = screen
      .getByTestId("tree-node-Food")
      .closest('[role="treeitem"]') as HTMLElement;
    // Parents stay FOLDED_W either way; only the summary dressing changes.
    expect(treeitem.style.width).toBe("232px");
    expect(treeitem.getAttribute("aria-label")).toBe(
      "Food, 100% of monthly spend"
    );
    expect(screen.queryByTestId("tree-count-Food")).not.toBeInTheDocument();
    expect(screen.queryByTestId("tree-ring-Food")).not.toBeInTheDocument();
  });

  it("reopening mid-exit rescues the subtree", async () => {
    renderGraph();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("tree-toggle-Food"));
    await waitFor(() =>
      expect(screen.getByTestId("tree-node-Cafes")).toBeInTheDocument()
    );

    await user.click(screen.getByTestId("tree-toggle-Food"));
    expect(
      screen.getByTestId("tree-node-Cafes").closest('[role="treeitem"]')
    ).toHaveAttribute("data-state", "closing");
    // Reopen before the 120ms commit lands.
    await user.click(screen.getByTestId("tree-toggle-Food"));
    // Outlive the exit timer: still mounted, toggle reads expanded.
    await waitFor(
      () =>
        expect(
          screen.getByTestId("tree-toggle-Food")
        ).toHaveAttribute("aria-label", "Collapse Food"),
      { timeout: 1000 }
    );
    expect(screen.getByTestId("tree-node-Cafes")).toBeInTheDocument();
  });
});

describe("LinearTreeGraph pinch zoom (P2-06 · D11)", () => {
  function camera() {
    const layer = screen.getByTestId("tree-pan-layer");
    const values = layer.style.transform.match(/translate3d\(([-\d.e]+)px, ([-\d.e]+)px, 0\) scale\(([-\d.e]+)\)/)!;
    return { x: Number(values[1]), y: Number(values[2]), scale: Number(values[3]) };
  }

  async function offsetCanvas(narrow: boolean) {
    if (narrow) {
      vi.stubGlobal("ResizeObserver", class {
        constructor(private cb: ResizeObserverCallback) {}
        observe(): void {
          this.cb([{ contentRect: { width: 50 } } as ResizeObserverEntry], this as unknown as ResizeObserver);
        }
        disconnect(): void {}
        unobserve(): void {}
      });
    }
    renderGraph();
    const canvas = await screen.findByTestId("tree-canvas");
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
      left: 40, top: 200, right: 440, bottom: 500, width: 400, height: 300,
      x: 40, y: 200, toJSON: () => ({}),
    });
    expect(camera().scale).toBe(narrow ? 0.5 : 0.75);
    return canvas;
  }

  it.each([false, true])("touch zoom preserves a local anchor and reaches both bounds (narrow=%s)", async (narrow) => {
    try {
      const canvas = await offsetCanvas(narrow);
      const startScale = camera().scale;
      fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 140, clientY: 300 });
      fireEvent.pointerDown(canvas, { pointerId: 2, clientX: 240, clientY: 300 });
      // Midpoint stays at canvas-local (150, 100), even though events are viewport-relative.
      fireEvent.pointerMove(canvas, { pointerId: 1, clientX: -10, clientY: 300 });
      fireEvent.pointerMove(canvas, { pointerId: 2, clientX: 390, clientY: 300 });
      expect(camera().scale).toBe(1.5);
      expect(camera().x).toBeCloseTo(150 * (1 - 1.5 / startScale));
      expect(camera().y).toBeCloseTo(100 * (1 - 1.5 / startScale));

      fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 185, clientY: 300 });
      fireEvent.pointerMove(canvas, { pointerId: 2, clientX: 195, clientY: 300 });
      expect(camera().scale).toBe(0.5);
      expect(camera().x).toBeCloseTo(150 * (1 - 0.5 / startScale));
      expect(camera().y).toBeCloseTo(100 * (1 - 0.5 / startScale));
      fireEvent.pointerUp(canvas, { pointerId: 1 });
      fireEvent.pointerUp(canvas, { pointerId: 2 });

      // A new pinch starts from the clamped effective floor, not an unclamped factor.
      fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 140, clientY: 300 });
      fireEvent.pointerDown(canvas, { pointerId: 2, clientX: 240, clientY: 300 });
      fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 90, clientY: 300 });
      fireEvent.pointerMove(canvas, { pointerId: 2, clientX: 290, clientY: 300 });
      expect(camera().scale).toBe(1);
      expect(camera().x).toBeCloseTo(150 * (1 - 1 / startScale));
      expect(camera().y).toBeCloseTo(100 * (1 - 1 / startScale));
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    }
  });

  it.each([false, true])("wheel zoom uses effective scale and local anchor (narrow=%s)", async (narrow) => {
    try {
      const canvas = await offsetCanvas(narrow);
      const startScale = camera().scale;
      fireEvent.wheel(canvas, { ctrlKey: true, clientX: 190, clientY: 300, deltaY: -Math.log(10) * 100 });
      expect(camera().scale).toBe(1.5);
      expect(camera().x).toBeCloseTo(150 * (1 - 1.5 / startScale));
      expect(camera().y).toBeCloseTo(100 * (1 - 1.5 / startScale));
      fireEvent.wheel(canvas, { ctrlKey: true, clientX: 190, clientY: 300, deltaY: -Math.log(2 / 3) * 100 });
      expect(camera().scale).toBe(1);
      expect(camera().x).toBeCloseTo(150 * (1 - 1 / startScale));
      expect(camera().y).toBeCloseTo(100 * (1 - 1 / startScale));
      fireEvent.wheel(canvas, { metaKey: true, clientX: 190, clientY: 300, deltaY: Math.log(10) * 100 });
      expect(camera().scale).toBe(0.5);
      expect(camera().x).toBeCloseTo(150 * (1 - 0.5 / startScale));
      expect(camera().y).toBeCloseTo(100 * (1 - 0.5 / startScale));
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    }
  });

  it("two-finger midpoint travel pans without changing scale", async () => {
    renderGraph();
    const canvas = await screen.findByTestId("tree-canvas");
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerDown(canvas, { pointerId: 2, clientX: 200, clientY: 100 });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 120, clientY: 130 });
    fireEvent.pointerMove(canvas, { pointerId: 2, clientX: 220, clientY: 130 });
    expect(camera()).toEqual({ x: 20, y: 30, scale: 0.75 });
  });

  it("two-pointer drag scales the canvas focal-stably", async () => {
    renderGraph();
    const canvas = await screen.findByTestId("tree-canvas");

    fireEvent.pointerDown(canvas, {
      pointerId: 1,
      clientX: 100,
      clientY: 100,
      button: 0,
    });
    fireEvent.pointerDown(canvas, {
      pointerId: 2,
      clientX: 200,
      clientY: 100,
      button: 0,
    });
    // Fingers spread 100 → 140: pinch ×1.4 over the 0.75× default step.
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 80, clientY: 100 });
    fireEvent.pointerMove(canvas, { pointerId: 2, clientX: 220, clientY: 100 });

    const panLayer = canvas.querySelector(
      '[data-testid="tree-pan-layer"]'
    ) as HTMLElement;
    await waitFor(() =>
      expect(panLayer.style.transform).toContain("scale(1.05)")
    );
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 80, clientY: 100 });
    fireEvent.pointerUp(canvas, { pointerId: 2, clientX: 220, clientY: 100 });
  });

  it("pointercancel evicts the finger without wedging pinch mode", async () => {
    renderGraph();
    const canvas = await screen.findByTestId("tree-canvas");

    fireEvent.pointerDown(canvas, {
      pointerId: 1,
      clientX: 100,
      clientY: 100,
      button: 0,
    });
    fireEvent.pointerDown(canvas, {
      pointerId: 2,
      clientX: 200,
      clientY: 100,
      button: 0,
    });
    fireEvent.pointerCancel(canvas, { pointerId: 2, clientX: 200, clientY: 100 });
    // Survivor pans again (no pinch, no jump): +10px travel.
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 110, clientY: 100 });

    const panLayer = canvas.querySelector(
      '[data-testid="tree-pan-layer"]'
    ) as HTMLElement;
    await waitFor(() =>
      expect(panLayer.style.transform).toContain("translate3d(10px")
    );
    // Pinch never engaged: product rests at the 0.75× default step.
    expect(panLayer.style.transform).toContain("scale(0.75)");
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 110, clientY: 100 });
  });
});

describe("LinearTreeGraph spotlight (P2-06)", () => {
  function renderOverForest() {
    const over = node({ name: "Splurge", monthlyBudgetCapCents: 10_000 });
    const big = node({ name: "Big", parentId: over.id, orderIndex: 0 });
    const calm = node({ name: "Calm", orderIndex: 1 });
    const spend = new Map<string, number>([[big.id, 60_000]]);
    const roots = hydrateCategoryTree([over, big, calm], spend);
    const repoDouble = {} as IExpenseRepository;
    render(
      <StorageProvider repository={repoDouble}>
        <LinearTreeGraph roots={roots} currency="USD" grandSpentCents={60_000} />
      </StorageProvider>
    );
  }

  it("spotlight expands over paths, dims the rest, restores on exit", async () => {
    renderOverForest();
    const user = userEvent.setup();
    const toggle = await screen.findByTestId("tree-spotlight");

    expect(toggle).toHaveAttribute("aria-pressed", "false");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");

    // Over path auto-expanded (600% → over); calm entry dimmed.
    await waitFor(() =>
      expect(screen.getByTestId("tree-node-Big")).toBeInTheDocument()
    );
    expect(
      screen.getByTestId("tree-node-Calm").closest('[role="treeitem"]')
    ).toHaveAttribute("data-dimmed", "true");
    expect(
      screen.getByTestId("tree-node-Big").closest('[role="treeitem"]')
    ).toHaveAttribute("data-dimmed", "false");

    // Exit restores the folded calm (Big prunes again, toggle flips back).
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    await waitFor(() =>
      expect(screen.queryByTestId("tree-node-Big")).not.toBeInTheDocument()
    );
  });

  it("spotlight is disabled when nothing is over budget", async () => {
    renderGraph();
    const toggle = await screen.findByTestId("tree-spotlight");
    expect(toggle).toBeDisabled();
    expect(toggle.title).toMatch(/all clear/i);
  });
});

describe("cascadeDelaysFor — domino leaves-inward (P2-06)", () => {
  it("deepest parents close first at 40ms per depth step", () => {
    const depthOf = new Map([
      ["root", 0],
      ["mid", 1],
      ["leaf-parent", 2],
    ]);
    expect(
      cascadeDelaysFor(["root", "mid", "leaf-parent"], depthOf)
    ).toEqual(
      new Map([
        ["root", 80],
        ["mid", 40],
        ["leaf-parent", 0],
      ])
    );
  });

  it("empty expansion yields no delays", () => {
    expect(cascadeDelaysFor([], new Map())).toEqual(new Map());
  });

  it("reset cascades before refolding (domino commit)", async () => {
    renderGraph();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("tree-toggle-Food"));
    await waitFor(() =>
      expect(screen.getByTestId("tree-node-Cafes")).toBeInTheDocument()
    );

    await user.click(screen.getByTestId("zoom-reset"));
    // Exit first (single-level fixture: zero cascade delay), then prune.
    expect(
      screen.getByTestId("tree-node-Cafes").closest('[role="treeitem"]')
    ).toHaveAttribute("data-state", "closing");
    await waitFor(() =>
      expect(screen.queryByTestId("tree-node-Cafes")).not.toBeInTheDocument()
    );
    // Folded summary returns on the parent.
    expect(screen.getByTestId("tree-count-Food")).toBeInTheDocument();
  });
});
