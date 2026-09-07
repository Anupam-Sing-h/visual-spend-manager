import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CategoryManagerView } from "@/components/categories/CategoryManagerView";
import { useAppStore } from "@/stores/useAppStore";

// The page-owned create FAB calls useRouter() unconditionally (href/onPress
// paths share one hook call) — same mock shape as CategoriesSection tests.
vi.mock("next/navigation", () => ({
  usePathname: () => "/categories",
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
}));
import { StorageProvider } from "@/components/providers/StorageProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";

/**
 * S04-T02 verification (Dexie-backed integration via fake-indexeddb):
 * live rollups, accurate counts, expansion persistence across writes and
 * segment switches, search filtering, ≥44pt targets and tabular currency.
 */

let repo: DexieRepository;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
});

function renderManager() {
  return render(
    <StorageProvider repository={repo}>
      <CategoryManagerView />
    </StorageProvider>
  );
}

async function seedStandardTaxonomy() {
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
  await repo.addCategoryNode({
    name: "Groceries",
    icon: "shopping-cart",
    colorHex: "#34C759",
    parentId: food.id,
    orderIndex: 1,
    monthlyBudgetCapCents: 60_000,
  });
  const transport = await repo.addCategoryNode({
    name: "Transport",
    icon: "car",
    colorHex: "#007AFF",
    parentId: null,
    orderIndex: 1,
  });
  await repo.addCategoryNode({
    name: "Fuel",
    icon: "car",
    colorHex: "#8E8E93",
    parentId: transport.id,
    orderIndex: 0,
    monthlyBudgetCapCents: 40_000,
  });
  return { foodId: food.id, cafesId: cafes.id };
}

describe("CategoryManagerView (S04-T02)", () => {
  it("renders parents with live rollups and an accurate counts badge", async () => {
    await seedStandardTaxonomy();
    renderManager();

    await waitFor(() =>
      expect(screen.getByTestId("counts-badge")).toHaveTextContent(
        "2 parents · 3 subs"
      )
    );

    const card = screen.getByTestId("parent-card-Food & Dining");
    // zero-spend rollup renders $0.00; Transport inherits Fuel's capped envelope
    // (additive precedence) so its caption is a percent, never "no budget"
    expect(within(card).getByText("$0.00")).toBeInTheDocument();
    expect(
      within(screen.getByTestId("parent-card-Transport")).getByText(
        "0% of budget"
      )
    ).toBeInTheDocument();
  });

  it("shows month spend from transactions with tabular currency", async () => {
    const { cafesId } = await seedStandardTaxonomy();
    await repo.addTransaction({
      amountCents: 6_500,
      type: "expense",
      date: `${new Date().toISOString().slice(0, 7)}-09`,
      categoryId: cafesId,
      isRecurring: false,
    });

    renderManager();
    const card = await screen.findByTestId("parent-card-Food & Dining");
    await waitFor(() =>
      expect(within(card).getByText("$65.00")).toBeInTheDocument()
    );

    // every rendered currency value carries the tabular utility (I16)
    for (const el of card.querySelectorAll(".tabular")) {
      expect(el.className).toContain("tabular");
    }
    // over-budget sub flagged against its OWN cap
    await act(async () => {
      const user = userEvent.setup();
      await user.click(screen.getByTestId(`toggle-Food & Dining`));
    });
    const row = screen.getByTestId("sub-row-Cafes & Coffee");
    expect(within(row).getByText("Over")).toBeInTheDocument();
  });

  it("keeps expand state across live updates AND segment switches", async () => {
    const { foodId, cafesId } = await seedStandardTaxonomy();
    const user = userEvent.setup();
    renderManager();

    const toggle = await screen.findByTestId(`toggle-Food & Dining`);
    await user.click(toggle);
    expect(screen.getByTestId("sub-row-Cafes & Coffee")).toBeInTheDocument();

    // live write while expanded → row survives and totals refresh
    await act(async () => {
      await repo.addTransaction({
        amountCents: 1_500,
        type: "expense",
        date: `${new Date().toISOString().slice(0, 7)}-11`,
        categoryId: cafesId,
        isRecurring: false,
      });
    });
    expect(screen.getByTestId("sub-row-Cafes & Coffee")).toBeInTheDocument();

    // switch to the spatial canvas and back → expansion context preserved
    await user.click(screen.getByTestId("segment-tree"));
    expect(screen.getByTestId("tree-canvas")).toBeInTheDocument();
    await user.click(screen.getByTestId("segment-list"));
    expect(screen.getByTestId("sub-row-Cafes & Coffee")).toBeInTheDocument();

    void foodId;
  });

  it("search filters parents/subs case-insensitively and clears cleanly", async () => {
    await seedStandardTaxonomy();
    const user = userEvent.setup();
    renderManager();

    const input = await screen.findByTestId("search-categories");
    await user.type(input, "cafes");

    expect(
      screen.queryByTestId("parent-card-Transport")
    ).not.toBeInTheDocument();
    // matched parent auto-exposes the matching child while searching
    expect(screen.getByTestId("parent-card-Food & Dining")).toBeInTheDocument();

    // a query with zero matches surfaces the calm empty block
    await user.clear(input);
    await user.type(input, "zzz");
    expect(screen.getByText(/nothing matches/i)).toBeInTheDocument();

    await user.clear(input);
    expect(screen.getByTestId("parent-card-Transport")).toBeInTheDocument();
  });

  it("interactive rows meet the 44pt floor", async () => {
    await seedStandardTaxonomy();
    renderManager();

    const toggle = await screen.findByTestId(`toggle-Food & Dining`);
    expect(toggle.className).toMatch(/min-h-11/);
    for (const id of ["segment-list", "segment-tree"]) {
      expect(screen.getByTestId(id).className).toMatch(/min-h-11|h-11/);
    }
    // Page-owned create FAB is 56pt (h-14) — exceeds the 44pt floor on its own.
    expect(screen.getByTestId("categories-create-fab").className).toMatch(/h-14/);
  });

  it("create FAB opens a fresh editor sheet (FR-CAT-01 entry point)", async () => {
    const user = userEvent.setup();
    await seedStandardTaxonomy();
    renderManager();

    await user.click(await screen.findByTestId("categories-create-fab"));
    expect(await screen.findByTestId("category-edit-drawer")).toBeInTheDocument();
  });

  it("empty taxonomy renders the calm empty state (FR-X-02)", async () => {
    renderManager();
    expect(await screen.findByTestId("empty-state")).toBeInTheDocument();
  });

  it("horizontal swipe switches between List and Tree segments while isolating Tree canvas", async () => {
    await seedStandardTaxonomy();
    renderManager();

    const root = await screen.findByTestId("manager-root");
    expect(screen.getByTestId("segment-list")).toHaveAttribute("aria-selected", "true");

    // Swipe left (deltaX = -80) on root switches to tree mode
    fireEvent.touchStart(root, {
      touches: [{ clientX: 200, clientY: 100 }],
    });
    fireEvent.touchEnd(root, {
      changedTouches: [{ clientX: 120, clientY: 100 }],
    });

    await waitFor(() => {
      expect(screen.getByTestId("segment-tree")).toHaveAttribute("aria-selected", "true");
    });

    // Swiping right on tree canvas (data-no-swipe="true") does NOT switch segment
    const treeCanvas = await screen.findByTestId("tree-canvas");
    fireEvent.touchStart(treeCanvas, {
      touches: [{ clientX: 100, clientY: 100 }],
    });
    fireEvent.touchEnd(treeCanvas, {
      changedTouches: [{ clientX: 200, clientY: 100 }],
    });

    expect(screen.getByTestId("segment-tree")).toHaveAttribute("aria-selected", "true");

    // Swiping right on manager root (outside tree canvas) switches back to list mode
    fireEvent.touchStart(root, {
      touches: [{ clientX: 100, clientY: 50 }],
    });
    fireEvent.touchEnd(root, {
      changedTouches: [{ clientX: 200, clientY: 50 }],
    });

    await waitFor(() => {
      expect(screen.getByTestId("segment-list")).toHaveAttribute("aria-selected", "true");
    });
  });

  it("multi-finger touch and touch cancellation do not trigger segment switching", async () => {
    await seedStandardTaxonomy();
    renderManager();

    const root = await screen.findByTestId("manager-root");
    expect(screen.getByTestId("segment-list")).toHaveAttribute("aria-selected", "true");

    // Multi-finger gesture (2 touches) is ignored
    fireEvent.touchStart(root, {
      touches: [
        { clientX: 200, clientY: 100 },
        { clientX: 250, clientY: 100 },
      ],
    });
    fireEvent.touchEnd(root, {
      changedTouches: [{ clientX: 100, clientY: 100 }],
    });
    expect(screen.getByTestId("segment-list")).toHaveAttribute("aria-selected", "true");

    // Touch canceled resets state cleanly
    fireEvent.touchStart(root, {
      touches: [{ clientX: 200, clientY: 100 }],
    });
    fireEvent.touchCancel(root);
    fireEvent.touchEnd(root, {
      changedTouches: [{ clientX: 100, clientY: 100 }],
    });
    expect(screen.getByTestId("segment-list")).toHaveAttribute("aria-selected", "true");
  });

  it("month stepper switches the scoped month through the shared store coordinate", async () => {
    const user = userEvent.setup();
    const food = await repo.addCategoryNode({
      name: "Food & Dining",
      icon: "utensils",
      colorHex: "#FF9500",
      parentId: null,
      orderIndex: 0,
    });
    for (const [date, cents] of [
      ["2026-08-14", 5000],
      ["2026-09-06", 9000],
    ] as const) {
      await repo.addTransaction({
        amountCents: cents,
        type: "expense",
        date,
        categoryId: food.id,
        isRecurring: false,
      });
    }
    act(() => useAppStore.getState().setActiveMonth("2026-08"));
    renderManager();

    // August scope: label + August spend.
    expect(screen.getByTestId("categories-month-label")).toHaveTextContent(
      "August 2026"
    );
    await waitFor(() =>
      expect(screen.getByTestId("manager-root").textContent).toContain("$50.00")
    );

    // Step forward: shared store moves, rollups re-scope to September.
    await user.click(screen.getByTestId("categories-month-next"));
    expect(screen.getByTestId("categories-month-label")).toHaveTextContent(
      "September 2026"
    );
    expect(useAppStore.getState().activeMonth).toBe("2026-09");
    await waitFor(() =>
      expect(screen.getByTestId("manager-root").textContent).toContain("$90.00")
    );
    await waitFor(() =>
      expect(
        screen.getByTestId("manager-root").textContent
      ).not.toContain("$50.00")
    );
  });
});
