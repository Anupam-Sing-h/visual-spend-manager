import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { CalendarGrid } from "./CalendarGrid";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useAppStore } from "@/stores/useAppStore";
import { formatDayTotal } from "@/utils/money";

/**
 * S03-T03 verification #2 (component level): bands resolve against the
 * SEEDED repository data and land on the cells as flat token classes.
 * Cross-theme visual fixtures run via the Playwright theme spec; the class
 * contract here proves the wiring is theme-independent.
 */
const TODAY = "2026-08-14";
const MONTH = "2026-08";

let repo: DexieRepository;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
  await repo.updateSettings({ currencyCode: "USD" });
  useAppStore.setState({ activeMonth: MONTH, activeDate: TODAY });
});

describe("CalendarGrid heatmap wiring (S03-T03)", () => {
  it("renders the five-band ladder from live budget + spend data", async () => {
    // $400 monthly cap across 31 days → D = ⌊40000/31⌋ = 1290¢/day
    await repo.setMonthlyBudget({
      monthYear: MONTH,
      totalBudgetCapCents: 40000,
    });
    const category = await repo.addCategoryNode({
      name: "Food",
      icon: "utensils",
      colorHex: "#34C759",
      parentId: null,
      orderIndex: 0,
    });

    // D=1290: quarter=322, half=645
    const days: Array<[string, number, string]> = [
      ["2026-08-02", 0, "skip"], // zero-spend day renders neutral via absence
      ["2026-08-03", 100, "heat-band-1"],
      ["2026-08-04", 500, "heat-band-2"],
      ["2026-08-05", 1200, "heat-band-3"],
      ["2026-08-06", 2500, "heat-over"],
    ];
    for (const [date, amount] of days.filter(([, a]) => a > 0)) {
      await repo.addTransaction({
        amountCents: amount,
        type: "expense",
        date,
        categoryId: category.id,
        isRecurring: false,
      });
    }

    render(<CalendarGrid yearMonth={MONTH} todayIso={TODAY} />);

    for (const [date, amount, expectedClass] of days.slice(1)) {
      const cell = await waitFor(() => {
        const found = screen
          .getAllByTestId("day-cell")
          .find((el) => el.getAttribute("data-iso-date") === date);
        // The live data must have landed BEFORE the class can be judged
        // (fitted display form — paise dropped/compacted past 8 glyphs).
        expect(found?.textContent).toContain(formatDayTotal(amount, "USD"));
        return found!;
      });
      expect(cell).toHaveClass(expectedClass);
    }

    // A spend-free in-month day stays neutral.
    const calmCell = screen
      .getAllByTestId("day-cell")
      .find((el) => el.getAttribute("data-iso-date") === "2026-08-10");
    expect(calmCell).toHaveClass("heat-neutral");
  });

  it("no configured budget → every cell neutral even with heavy spend", async () => {
    const category = await repo.addCategoryNode({
      name: "Food",
      icon: "utensils",
      colorHex: "#34C759",
      parentId: null,
      orderIndex: 0,
    });
    await repo.addTransaction({
      amountCents: 999999,
      type: "expense",
      date: "2026-08-09",
      categoryId: category.id,
      isRecurring: false,
    });

    render(<CalendarGrid yearMonth={MONTH} todayIso={TODAY} />);

    const cell = await waitFor(() => {
      const found = screen
        .getAllByTestId("day-cell")
        .find((el) => el.getAttribute("data-iso-date") === "2026-08-09");
      expect(found).toBeDefined();
      return found!;
    });
    expect(cell).toHaveClass("heat-neutral");
  });

  it("dailyBurnCapCents overrides the monthly fallback", async () => {
    await repo.setMonthlyBudget({
      monthYear: MONTH,
      totalBudgetCapCents: 40000,
      dailyBurnCapCents: 1000, // quarter=250, half=500
    });
    const category = await repo.addCategoryNode({
      name: "Food",
      icon: "utensils",
      colorHex: "#34C759",
      parentId: null,
      orderIndex: 0,
    });
    await repo.addTransaction({
      amountCents: 600, // would be tint-2 under monthly math; tint-3 under override
      type: "expense",
      date: "2026-08-12",
      categoryId: category.id,
      isRecurring: false,
    });

    render(<CalendarGrid yearMonth={MONTH} todayIso={TODAY} />);

    const cell = await waitFor(() => {
      const found = screen
        .getAllByTestId("day-cell")
        .find((el) => el.getAttribute("data-iso-date") === "2026-08-12");
      expect(found?.textContent).toContain(formatDayTotal(600, "USD"));
      return found!;
    });
    expect(cell).toHaveClass("heat-band-3");
  });
});
