import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CategoriesSection } from "./CategoriesSection";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { hydrateViewPrefs, useAppStore } from "@/stores/useAppStore";
import { collectSubtreeIds } from "@/utils/categoryTree";

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/reports",
  useSearchParams: () => new URLSearchParams(),
}));

// Large chunk (forest + donut) needs longer vitest timeout under full-suite load.
vi.setConfig({ testTimeout: 20_000 });

let repo: DexieRepository;
let housingId: string;
let foodId: string;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
  await repo.updateSettings({ currencyCode: "USD" });
  localStorage.clear();
  useAppStore.setState({
    activeMonth: null,
    activeDate: null,
    viewMode: "month",
    activeDrawer: null,
    subtreeFilterId: null,
    reportsTab: "categories",
    reportsSegmentId: null,
  });
  hydrateViewPrefs("2026-08-14");

  const housing = await repo.addCategoryNode({
    name: "Housing & Living",
    icon: "home",
    colorHex: "#007AFF",
    parentId: null,
    orderIndex: 0,
  });
  const food = await repo.addCategoryNode({
    name: "Food & Dining",
    icon: "utensils",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 1,
  });
  housingId = housing.id;
  foodId = food.id;

  await repo.setMonthlyBudget({
    monthYear: "2026-08",
    totalBudgetCapCents: 500_000,
  });
  await repo.addTransaction({
    amountCents: 165_000,
    type: "expense",
    date: "2026-08-02",
    categoryId: housingId,
    isRecurring: false,
  });
  await repo.addTransaction({
    amountCents: 85_000,
    type: "expense",
    date: "2026-08-08",
    categoryId: foodId,
    isRecurring: false,
  });
});

async function renderCategories() {
  render(<CategoriesSection />);
  await screen.findByTestId("categories-section", {}, { timeout: 8000 });
  // Donut segments appear after forest resolves.
  await screen.findByTestId(`donut-segment-${housingId}`, {}, { timeout: 8000 });
}

describe("CategoriesSection tri-sync (S05-T04)", () => {
  it("tapping a donut segment highlights the legend chip and the ranked row and pulls the segment out", async () => {
    await renderCategories();

    fireEvent.click(screen.getByTestId(`donut-segment-${housingId}`));

    await waitFor(() =>
      expect(screen.getByTestId(`donut-legend-${housingId}`)).toHaveAttribute(
        "aria-pressed",
        "true"
      )
    );
    expect(screen.getByTestId(`ranked-row-${housingId}`)).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(screen.getByTestId(`donut-segment-${housingId}`)).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(screen.getByTestId(`ranked-row-${housingId}`)).toHaveAttribute(
      "data-active",
      "true"
    );
    expect(
      screen.getByTestId(`donut-segment-wrap-${housingId}`).getAttribute("transform")
    ).toMatch(/translate\(/);

    // Siblings stay inactive.
    expect(screen.getByTestId(`donut-legend-${foodId}`)).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    expect(screen.getByTestId(`donut-segment-${foodId}`)).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    expect(screen.getByTestId(`ranked-row-${foodId}`)).toHaveAttribute(
      "data-active",
      "false"
    );
  });

  it("selected slice shows amount + share in the hole and the full name in the caption (no ring overlap)", async () => {
    await renderCategories();

    fireEvent.click(screen.getByTestId(`donut-segment-${housingId}`));

    // Housing: 165000 / 250000 = 66.0%.
    await waitFor(() =>
      expect(screen.getByTestId("donut-active-caption")).toHaveTextContent(
        "Housing & Living"
      )
    );
    expect(screen.getByTestId("donut-chart-center-label")).toHaveTextContent(
      "1,650.00"
    );
    // The hole holds numbers only — the name can never bleed under the ring.
    expect(screen.getByTestId("donut-chart-center-sublabel")).toHaveTextContent(
      "66.0%"
    );
    expect(
      screen.getByTestId("donut-chart-center-sublabel").textContent
    ).not.toContain("Housing");

    // Deselecting clears the caption; the hole falls back to the total.
    fireEvent.click(screen.getByTestId(`donut-segment-${housingId}`));
    await waitFor(() =>
      expect(
        screen.queryByTestId("donut-active-caption")
      ).not.toBeInTheDocument()
    );
    expect(screen.getByTestId("donut-chart-center-sublabel")).toHaveTextContent(
      "Total Outflow"
    );
  });

  it("tapping a ranked-list row pulls the donut segment out and highlights the legend (list→arc direction)", async () => {
    const user = userEvent.setup();
    await renderCategories();

    await user.click(screen.getByTestId(`ranked-row-${foodId}`));

    await waitFor(() =>
      expect(
        screen.getByTestId(`donut-segment-wrap-${foodId}`).getAttribute("transform")
      ).toMatch(/translate\(/)
    );
    expect(screen.getByTestId(`donut-legend-${foodId}`)).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(screen.getByTestId(`ranked-row-${foodId}`)).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(screen.getByTestId(`donut-segment-${foodId}`)).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(screen.getByTestId(`ranked-row-${foodId}`)).toHaveAttribute(
      "data-active",
      "true"
    );
  });

  it("tapping the legend chip tri-syncs to the donut and the ranked list", async () => {
    const user = userEvent.setup();
    await renderCategories();

    await user.click(screen.getByTestId(`donut-legend-${housingId}`));
    await waitFor(() =>
      expect(screen.getByTestId(`ranked-row-${housingId}`)).toHaveAttribute(
        "data-active",
        "true"
      )
    );
    expect(
      screen.getByTestId(`donut-segment-wrap-${housingId}`).getAttribute("transform")
    ).toMatch(/translate\(/);
  });

  it("zero-spend month renders the documented empty-state donut, not NaN paths", async () => {
    await resetDatabaseForTests();
    repo = new DexieRepository();
    await repo.updateSettings({ currencyCode: "USD" });
    // Seed categories but no transactions for August.
    await repo.addCategoryNode({
      name: "Housing & Living",
      icon: "home",
      colorHex: "#007AFF",
      parentId: null,
      orderIndex: 0,
    });
    // Re-render fresh.
    render(<CategoriesSection />);
    await screen.findByTestId("categories-section", {}, { timeout: 8000 });
    await screen.findByTestId("donut-chart", {}, { timeout: 8000 });

    const svg = screen.getByTestId("donut-chart");
    expect(svg.innerHTML).not.toContain("NaN");
    expect(screen.getByTestId("donut-chart-center-sublabel")).toHaveTextContent(
      "No expenses"
    );
    expect(screen.getByTestId("ranked-list-empty")).toBeInTheDocument();
  });
});

describe("Sub-category drill-down + ledger deep-link (S05-T05)", () => {
  let groceriesId: string;
  let restaurantsId: string;
  let cafesId: string;

  beforeEach(async () => {
    await resetDatabaseForTests();
    repo = new DexieRepository();
    await repo.updateSettings({ currencyCode: "USD" });
    localStorage.clear();
    pushMock.mockClear();
    useAppStore.setState({
      activeMonth: null,
      activeDate: null,
      viewMode: "month",
      activeDrawer: null,
      subtreeFilterId: null,
      reportsTab: "categories",
      reportsSegmentId: null,
    });
    hydrateViewPrefs("2026-08-14");

    const food = await repo.addCategoryNode({
      name: "Food & Dining",
      icon: "utensils",
      colorHex: "#FF9500",
      parentId: null,
      orderIndex: 0,
    });
    foodId = food.id;
    const groceries = await repo.addCategoryNode({
      name: "Groceries",
      icon: "shopping-cart",
      colorHex: "#FF9500",
      parentId: foodId,
      orderIndex: 0,
    });
    const restaurants = await repo.addCategoryNode({
      name: "Restaurants",
      icon: "utensils-crossed",
      colorHex: "#FF9500",
      parentId: foodId,
      orderIndex: 1,
    });
    const cafes = await repo.addCategoryNode({
      name: "Cafes & Coffee",
      icon: "coffee",
      colorHex: "#FF9500",
      parentId: foodId,
      orderIndex: 2,
    });
    groceriesId = groceries.id;
    restaurantsId = restaurants.id;
    cafesId = cafes.id;

    const housing = await repo.addCategoryNode({
      name: "Housing & Living",
      icon: "home",
      colorHex: "#007AFF",
      parentId: null,
      orderIndex: 1,
    });
    housingId = housing.id;

    // Child spends: Groceries 520, Restaurants 210, Cafes 65; direct on parent 55 (= 850 total for Food).
    await repo.addTransaction({ amountCents: 52_000, type: "expense", date: "2026-08-02", categoryId: groceriesId, isRecurring: false });
    await repo.addTransaction({ amountCents: 21_000, type: "expense", date: "2026-08-03", categoryId: restaurantsId, isRecurring: false });
    await repo.addTransaction({ amountCents: 6_500, type: "expense", date: "2026-08-04", categoryId: cafesId, isRecurring: false });
    await repo.addTransaction({ amountCents: 5_500, type: "expense", date: "2026-08-05", categoryId: foodId, isRecurring: false });
    // Housing spend outside the drilled subtree — proves filter isolation.
    await repo.addTransaction({ amountCents: 165_000, type: "expense", date: "2026-08-06", categoryId: housingId, isRecurring: false });
  });

  async function renderDrill() {
    render(<CategoriesSection />);
    await screen.findByTestId("categories-section", {}, { timeout: 8000 });
    await screen.findByTestId(`donut-segment-${foodId}`, {}, { timeout: 8000 });
  }

  it("tapping a parent segment reveals its children ranked and the parent-direct row", async () => {
    await renderDrill();

    fireEvent.click(screen.getByTestId(`donut-segment-${foodId}`));
    const drillCard = await screen.findByTestId("drilldown-card");

    // Children appear ranked by spend (Groceries first).
    const list = drillCard.querySelector('[data-testid="drilldown-list"]')!;
    const rows = [...list.querySelectorAll('[data-testid^="ranked-row-"]')];
    expect(rows.length).toBe(4); // 3 children + 1 direct row
    expect(rows[0]!.textContent).toContain("Groceries");
    expect(rows[rows.length - 1]!.textContent).toContain("(direct)");
    // Direct row amount is the exact remainder (85000 - 52000 - 21000 - 6500 = 5500).
    expect(drillCard.textContent).toContain("$55.00");
    // Share of direct row vs parent total (5500/85000 = 6.5%).
    expect(drillCard.textContent).toContain("6.5%");
  });

  it("View in Ledger deep-link round-trips to EXACTLY that subtree's transactions", async () => {
    await renderDrill();
    fireEvent.click(screen.getByTestId(`donut-segment-${foodId}`));
    await screen.findByTestId("drilldown-card");

    const user = userEvent.setup();
    await user.click(screen.getByTestId("view-in-ledger"));

    // Contract: sets the ledger's subtree filter and navigates.
    expect(useAppStore.getState().subtreeFilterId).toBe(foodId);
    expect(pushMock).toHaveBeenCalledWith("/ledger");

    // Simulate ledger consumption: expand the stored id to its full subtree
    // (same helper the ledger will use in S05-T09) and filter.
    const forest = await repo.getCategoryTree("2026-08");
    const foodItem = forest.find((r) => r.id === foodId)!;
    const subtreeIds = collectSubtreeIds(foodItem);
    subtreeIds.add(foodId);
    const allTxs = await repo.getTransactionsByMonth("2026-08");
    const filtered = allTxs.filter((tx) => !tx.isDeleted && subtreeIds.has(tx.categoryId));
    // Exactly the 4 Food-subtree rows, none of Housing's.
    expect(filtered).toHaveLength(4);
    expect(filtered.every((tx) => tx.categoryId !== housingId)).toBe(true);
    const total = filtered.reduce((sum, tx) => sum + tx.amountCents, 0);
    expect(total).toBe(85_000); // reconciles to the parent rollup
  });

  it("parent-with-direct-transactions edge: drill total reconciles and Back restores the parent list", async () => {
    const user = userEvent.setup();
    await renderDrill();

    fireEvent.click(screen.getByTestId(`donut-segment-${foodId}`));
    await screen.findByTestId("drilldown-card");
    expect(screen.getByTestId("drilldown-list")).toBeInTheDocument();

    // Back returns to the identical parent ranked card (state preservation).
    await user.click(screen.getByTestId("drilldown-back"));
    await waitFor(() => expect(screen.getByTestId("categories-ranked-card")).toBeInTheDocument());
    expect(screen.queryByTestId("drilldown-card")).not.toBeInTheDocument();
    expect(useAppStore.getState().reportsSegmentId).toBeNull();
    // Parent list still tri-synced and still shows both roots.
    expect(screen.getByTestId(`ranked-row-${foodId}`)).toBeInTheDocument();
    expect(screen.getByTestId(`ranked-row-${housingId}`)).toBeInTheDocument();
  });
});
