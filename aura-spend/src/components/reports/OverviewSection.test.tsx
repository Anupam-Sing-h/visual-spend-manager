import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { OverviewSection } from "./OverviewSection";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { hydrateViewPrefs, useAppStore } from "@/stores/useAppStore";
import { currentIsoDate } from "@/hooks/useCalendarMatrix";
import { daysElapsedFor, kpiUsageStatus, projectEom } from "@/utils/projection";
import { formatCents } from "@/utils/money";

/**
 * S05-T02 component suite — figures rendered from the REAL Dexie engine
 * (fake-indexeddb) must equal the raw-row recomputation, and styling
 * contracts (signs, tabular, degradation) must hold.
 */

let repo: DexieRepository;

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
    reportsTab: "overview",
  });
  hydrateViewPrefs("2026-08-14");
});

async function seedAugust(): Promise<void> {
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
  await repo.setMonthlyBudget({
    monthYear: "2026-08",
    totalBudgetCapCents: 500_000,
  });
  await repo.addTransaction({
    amountCents: 520_000,
    type: "income",
    date: "2026-08-01",
    categoryId: food.id,
    isRecurring: false,
  });
  await repo.addTransaction({
    amountCents: 165_000,
    type: "expense",
    date: "2026-08-02",
    categoryId: housing.id,
    isRecurring: false,
  });
  await repo.addTransaction({
    amountCents: 85_000,
    type: "expense",
    date: "2026-08-08",
    categoryId: food.id,
    isRecurring: false,
  });
}

async function renderOverview() {
  render(<OverviewSection />);
  await waitFor(() =>
    expect(screen.queryByTestId("overview-loading")).not.toBeInTheDocument()
  );
}

describe("OverviewSection (S05-T02)", () => {
  it("reconciles: rendered figures equal independent recomputation of raw rows", async () => {
    await seedAugust();
    await renderOverview();

    const rows = await repo.getTransactionsByMonth("2026-08");
    let income = 0;
    let expense = 0;
    for (const tx of rows) {
      if (tx.isDeleted) continue;
      if (tx.type === "income") income += tx.amountCents;
      else if (tx.type === "expense") expense += tx.amountCents;
    }

    expect(screen.getByTestId("overview-inflow")).toHaveTextContent(
      formatCents(income, "USD")
    );
    expect(screen.getByTestId("overview-outflow")).toHaveTextContent(
      formatCents(expense, "USD")
    );
    const net = screen.getByTestId("overview-net");
    expect(net.textContent).toContain("Net");
    // Exact figure lives in <Money>'s sr-only node (auto hides .00 visually).
    expect(
      within(net).getByText(formatCents(income - expense, "USD"))
    ).toBeInTheDocument();
    const expectedRate = Math.round(((income - expense) * 10_000) / income);
    expect(screen.getByTestId("overview-net-rate")).toHaveTextContent(
      `${(expectedRate / 100).toFixed(1)}%`
    );
  });

  it("burn gauge projects EOM vs cap via the shared projection helper (S05-T03)", async () => {
    await seedAugust(); // income 5200.00, expenses 2500.00, cap 5000.00
    await renderOverview();

    // Mirror the component's clock seam exactly: elapsed days from the REAL
    // today against the seeded August fixture.
    const elapsed = daysElapsedFor("2026-08", currentIsoDate(), 31);
    const projected = projectEom(250_000, elapsed, 31);
    const gauge = screen.getByTestId("overview-gauge");
    // Exact projection is sr-only inside <Money> (robust to auto .00-hiding).
    expect(
      within(screen.getByTestId("overview-projected")).getByText(
        formatCents(projected, "USD")
      )
    ).toBeInTheDocument();
    // P2-05: the gauge number rolls (integer cents) while screen readers get
    // the final value only — poll until the roll settles, never synchronously.
    await waitFor(() =>
      expect(gauge.textContent).toContain(
        `${Math.round((projected / 500_000) * 100)}%`
      )
    );
    expect(screen.getByTestId("gauge-arc")).toHaveAttribute("role", "img");
  });

  it("projection card shows the pace verdict pill + daily-pace strip (RC6-05c)", async () => {
    await seedAugust(); // expenses 2500.00, cap 5000.00
    await renderOverview();

    const elapsed = daysElapsedFor("2026-08", currentIsoDate(), 31);
    const projected = projectEom(250_000, elapsed, 31);
    const status = kpiUsageStatus(projected, 500_000);
    const remainingDays = Math.max(1, 31 - elapsed + 1);
    const allowed = Math.max(0, Math.round((500_000 - 250_000) / remainingDays));

    const pill = screen.getByTestId("overview-pace-pill");
    expect(pill).toHaveTextContent(
      status === "over" ? "Projected over" : status === "limit" ? "Projected at limit" : status === "warn" ? "Nearing budget" : "On track"
    );
    const strip = screen.getByTestId("overview-pace-strip");
    expect(strip).toHaveTextContent(`${remainingDays}d left in Aug`);
    if (status === "over") {
      expect(strip).toHaveTextContent("over by");
    } else {
      expect(strip.textContent).toContain("/day to finish in cap");
      expect(
        within(strip).getByText(formatCents(allowed, "USD"))
      ).toBeInTheDocument();
    }
  });

  it("projection card verdict is explicitly projected past the cap", async () => {
    const cat = await repo.addCategoryNode({ name: "Splurge", icon: "zap", colorHex: "#FF3B30", parentId: null, orderIndex: 0 });
    await repo.setMonthlyBudget({ monthYear: "2026-08", totalBudgetCapCents: 10_000 });
    await repo.addTransaction({ amountCents: 60_000, type: "expense", date: "2026-08-05", categoryId: cat.id, isRecurring: false });
    await renderOverview();

    expect(screen.getByTestId("overview-pace-pill")).toHaveTextContent("Projected over");
    expect(screen.getByTestId("overview-pace-strip")).toHaveTextContent("over by");
  });

  it("gauge degrades to guidance copy when no budget exists", async () => {
    const cat = await repo.addCategoryNode({ name: "Fun", icon: "ticket", colorHex: "#AF52DE", parentId: null, orderIndex: 0 });
    await repo.addTransaction({ amountCents: 5000, type: "expense", date: "2026-08-05", categoryId: cat.id, isRecurring: false });
    await renderOverview();
    expect(screen.getByTestId("overview-gauge")).toHaveTextContent(
      "Set a monthly budget to see your burn-rate projection."
    );
    expect(screen.queryByTestId("gauge-arc")).not.toBeInTheDocument();
  });

  it("negative-net month renders coral with explicit negative figures", async () => {    const cat = await repo.addCategoryNode({
      name: "Fun",
      icon: "ticket",
      colorHex: "#AF52DE",
      parentId: null,
      orderIndex: 0,
    });
    await repo.addTransaction({
      amountCents: 90_000,
      type: "expense",
      date: "2026-08-05",
      categoryId: cat.id,
      isRecurring: false,
    });
    await repo.addTransaction({
      amountCents: 40_000,
      type: "income",
      date: "2026-08-06",
      categoryId: cat.id,
      isRecurring: false,
    });

    await renderOverview();
    const rate = screen.getByTestId("overview-net-rate");
    expect(rate.className).toContain("text-coral");
    expect(rate.textContent).toMatch(/^-/);
    // <Money> renders the true minus (U+2212); exact amount is sr-only.
    const negNet = screen.getByTestId("overview-net");
    expect(negNet.textContent).toContain("Net");
    expect(
      within(negNet).getByText(formatCents(-50_000, "USD").replace(/-/g, "−"))
    ).toBeInTheDocument();
  });

  it("top-3 ties break deterministically and fewer-than-3 degrades gracefully", async () => {
    // Two parents with EXACTLY equal spend; a third with more.
    const a = await repo.addCategoryNode({ name: "Beta", icon: "tag", colorHex: "#8E8E93", parentId: null, orderIndex: 0 });
    const b = await repo.addCategoryNode({ name: "Alpha", icon: "tag", colorHex: "#8E8E93", parentId: null, orderIndex: 1 });
    const c = await repo.addCategoryNode({ name: "Gamma", icon: "tag", colorHex: "#8E8E93", parentId: null, orderIndex: 2 });
    const mk = (categoryId: string, date: string, amountCents = 1000) =>
      repo.addTransaction({ amountCents, type: "expense", date, categoryId, isRecurring: false });
    await mk(c.id, "2026-08-01", 2000);
    await mk(b.id, "2026-08-02");
    await mk(a.id, "2026-08-03");

    await renderOverview();
    const rows = screen.getAllByTestId("overview-top3-row");
    expect(rows).toHaveLength(3);
    // Gamma first (1000 > tie), then the tie Alpha < Beta by name.
    expect(rows[0]!.textContent).toContain("Gamma");
    expect(rows[1]!.textContent).toContain("Alpha");
    expect(rows[2]!.textContent).toContain("Beta");
  });

  it("empty month renders calm empty states (FR-X-02)", async () => {
    await renderOverview();
    expect(screen.getByTestId("overview-top3-empty")).toBeVisible();
    expect(screen.getByTestId("overview-peak-value")).toHaveTextContent(
      formatCents(0, "USD")
    );
    expect(screen.getByTestId("overview-peak")).toHaveTextContent(
      "No expenses logged"
    );
  });

  it("'See All' hands off to the Categories sub-tab (shared shell state)", async () => {
    const user = userEvent.setup();
    await seedAugust();
    await renderOverview();
    await user.click(screen.getByTestId("overview-see-all"));
    expect(useAppStore.getState().reportsTab).toBe("categories");
  });

  it("every currency/metric value carries the tabular class (I16 audit)", async () => {
    await seedAugust();
    await renderOverview();
    const tabularTargets = [
      screen.getByTestId("overview-inflow"),
      screen.getByTestId("overview-outflow"),
      screen.getByTestId("overview-net"),
      screen.getByTestId("overview-net-rate"),
      ...screen.getAllByTestId("overview-top3-row").flatMap((row) => [
        row.querySelector("[data-testid='overview-top3-share']")!,
        row.lastElementChild!,
      ]),
    ];
    for (const el of tabularTargets) {
      expect(el.className).toContain("tabular");
    }
  });
});
