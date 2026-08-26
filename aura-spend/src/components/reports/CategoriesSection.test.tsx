import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CategoriesSection } from "./CategoriesSection";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { hydrateViewPrefs, useAppStore } from "@/stores/useAppStore";

// Large chunk (forest + donut) needs longer vitest timeout under full-suite load.
vi.setConfig({ testTimeout: 20_000 });

let repo: DexieRepository;
let housingId: string;
let foodId: string;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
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
        "aria-current",
        "true"
      )
    );
    expect(screen.getByTestId(`ranked-row-${housingId}`)).toHaveAttribute(
      "data-active",
      "true"
    );
    expect(
      screen.getByTestId(`donut-segment-wrap-${housingId}`).getAttribute("transform")
    ).toMatch(/translate\(/);

    // Siblings stay inactive.
    expect(screen.getByTestId(`donut-legend-${foodId}`)).not.toHaveAttribute(
      "aria-current",
      "true"
    );
    expect(screen.getByTestId(`ranked-row-${foodId}`)).toHaveAttribute(
      "data-active",
      "false"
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
      "aria-current",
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
