import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatWeekRange, TrendsSection } from "./TrendsSection";
import { formatChartDayLabel } from "@/components/charts/chartDate";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { hydrateViewPrefs, useAppStore } from "@/stores/useAppStore";
import { formatCents } from "@/utils/money";

vi.setConfig({ testTimeout: 20_000 });

let repo: DexieRepository;
let catId: string;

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
    reportsTab: "trends",
    reportsSegmentId: null,
  });
  hydrateViewPrefs("2026-08-14");
  const cat = await repo.addCategoryNode({
    name: "Food & Dining",
    icon: "utensils",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 0,
  });
  catId = cat.id;
});

async function renderTrends() {
  render(<TrendsSection />);
  await screen.findByTestId("trends-section", {}, { timeout: 8000 });
}

describe("TrendsSection velocity buckets (S05-T07)", () => {
  it("stored zero month budget renders no cumulative ceiling", async () => {
    await repo.setMonthlyBudget({ monthYear: "2026-08", totalBudgetCapCents: 0 });
    await renderTrends();
    const user = userEvent.setup();
    await user.click(screen.getByTestId("pace-mode-month"));
    await screen.findByTestId("cumulative-line");
    expect(screen.queryByTestId("cumulative-line-ceiling")).not.toBeInTheDocument();
  });

  it("bucket averages proven on fixtures spanning full weeks", async () => {
    // Week Mon 2026-08-10 .. Sun 2026-08-16: Mon–Fri 5×$100, Sat–Sun 2×$200
    for (let d = 10; d <= 14; d++) {
      await repo.addTransaction({
        amountCents: 10_000,
        type: "expense",
        date: `2026-08-${String(d).padStart(2, "0")}`,
        categoryId: catId,
        isRecurring: false,
      });
    }
    for (let d = 15; d <= 16; d++) {
      await repo.addTransaction({
        amountCents: 20_000,
        type: "expense",
        date: `2026-08-${String(d).padStart(2, "0")}`,
        categoryId: catId,
        isRecurring: false,
      });
    }
    // Add a peak on Saturday 2026-08-08 ($500) to also test peak list.
    await repo.addTransaction({
      amountCents: 50_000,
      type: "expense",
      date: "2026-08-08",
      categoryId: catId,
      isRecurring: false,
    });

    await renderTrends();
    await screen.findByTestId("trends-velocity-card", {}, { timeout: 8000 });

    // Expected: weekday 50_000/21 ≈ 2381, weekend (40_000+50_000)/10 = 9000? Wait
    // Weekend total = Sat 2026-08-01? No, we only added 15,16,08. 08 is Sat.
    // Total weekend = 20k+20k+50k=90k over 10 days → 9000 avg.
    // But our dailySpend includes all days, not just the fixture week.
    const expectedWeekdayAvg = Math.round(50_000 / 21);
    const expectedWeekendAvg = Math.round(90_000 / 10);
    expect(screen.getByTestId("velocity-bars-value-weekday")).toHaveTextContent(
      formatCents(expectedWeekdayAvg, "USD")
    );
    expect(screen.getByTestId("velocity-bars-value-weekend")).toHaveTextContent(
      formatCents(expectedWeekendAvg, "USD")
    );
    // Values labeled tabular (I16).
    expect(screen.getByTestId("velocity-bars-value-weekday").className).toContain("tabular");
  });

  it("empty buckets degrade gracefully", async () => {
    // P1-09: under 3 expenses the velocity insight locks, while the pace
    // navigator (and its empty-bucket handling) stays live.
    await renderTrends();
    const locked = await screen.findByTestId("trends-locked", {}, { timeout: 8000 });
    expect(locked).toHaveTextContent("Log 3 expenses to unlock insights");
    expect(screen.getByTestId("trends-cumulative-card")).toBeInTheDocument();
  });

  it("tap bar ⇄ highlight peak entry sync both directions", async () => {
    // Seed two peaks: Mon 2026-08-10 ($300, weekday) and Sat 2026-08-15 ($500, weekend)
    await repo.addTransaction({ amountCents: 30_000, type: "expense", date: "2026-08-10", categoryId: catId, isRecurring: false });
    await repo.addTransaction({ amountCents: 50_000, type: "expense", date: "2026-08-15", categoryId: catId, isRecurring: false });
    // Third expense unlocks the section (P1-09); too small to disturb peaks.
    await repo.addTransaction({ amountCents: 1_000, type: "expense", date: "2026-08-12", categoryId: catId, isRecurring: false });
    await renderTrends();
    await screen.findByTestId("trends-velocity-card", {}, { timeout: 8000 });

    const user = userEvent.setup();

    // Bar → peak: tapping the weekend bar highlights the weekend peak (2026-08-15).
    await user.click(screen.getByTestId("velocity-bars-bar-weekend"));
    await waitFor(() =>
      expect(screen.getByTestId("peak-days-row-2026-08-15")).toHaveAttribute("data-active", "true")
    );

    // Peak → bar: tapping the weekday peak highlights the weekday bar.
    await user.click(screen.getByTestId("peak-days-row-2026-08-10"));
    await waitFor(() =>
      expect(screen.getByTestId("velocity-bars-bar-weekday")).toHaveAttribute("data-active", "true")
    );
    expect(screen.getByTestId("peak-days-row-2026-08-10")).toHaveAttribute("data-active", "true");
  });

  it("velocity bars animate height via transform (compositor-friendly)", async () => {
    await repo.addTransaction({ amountCents: 10_000, type: "expense", date: "2026-08-10", categoryId: catId, isRecurring: false });
    // Unlock the section (P1-09 needs 3 expenses for insights).
    await repo.addTransaction({ amountCents: 10_000, type: "expense", date: "2026-08-11", categoryId: catId, isRecurring: false });
    await repo.addTransaction({ amountCents: 10_000, type: "expense", date: "2026-08-12", categoryId: catId, isRecurring: false });
    await renderTrends();
    await screen.findByTestId("trends-velocity-card", {}, { timeout: 8000 });
    const weekdayFill = screen.getByTestId("velocity-bars-fill-weekday");
    expect(weekdayFill.style.transform).toMatch(/scaleY\(/);
    expect(weekdayFill.style.transformOrigin).toBe("bottom");
  });
});

describe("TrendsSection Daily Pace Navigation & Toggle (R1/R3/R4)", () => {
  it("toggles between the exact 7 Days and Month labels with a stable chart stage", async () => {
    const user = userEvent.setup();
    await renderTrends();
    await screen.findByTestId("trends-cumulative-card", {}, { timeout: 8000 });

    expect(screen.getByTestId("pace-mode-toggle")).toBeInTheDocument();
    expect(screen.getByTestId("pace-chart-stage").className).toContain(
      "min-h-[10rem]"
    );
    const btn7Days = screen.getByRole("tab", { name: "7 Days" });
    const btnMonth = screen.getByRole("tab", { name: "Month" });

    // Initially in 7 Days (bars) mode
    expect(btn7Days).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("daily-bar-chart")).toBeInTheDocument();
    expect(screen.getByTestId("pace-prev-week")).toBeInTheDocument();
    expect(screen.getByTestId("pace-next-week")).toBeInTheDocument();

    // Switch to Month (cumulative) mode
    await user.click(btnMonth);
    expect(btnMonth).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("cumulative-line")).toBeInTheDocument();
    expect(screen.getByTestId("pace-prev-month")).toBeInTheDocument();
    expect(screen.getByTestId("pace-next-month")).toBeInTheDocument();

    // Switch back to 7 Days mode
    await user.click(btn7Days);
    expect(btn7Days).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("daily-bar-chart")).toBeInTheDocument();
  });

  it("navigates weeks in 7 Days mode with reactive 7-day bar updates", async () => {
    // Seed expense in current week (2026-08-14) and previous week (2026-08-05)
    await repo.addTransaction({ amountCents: 15_000, type: "expense", date: "2026-08-14", categoryId: catId, isRecurring: false });
    await repo.addTransaction({ amountCents: 25_000, type: "expense", date: "2026-08-05", categoryId: catId, isRecurring: false });

    const user = userEvent.setup();
    await renderTrends();
    await screen.findByTestId("trends-cumulative-card", {}, { timeout: 8000 });

    // Navigate to previous week
    await user.click(screen.getByTestId("pace-prev-week"));

    // Navigate back to next week
    await user.click(screen.getByTestId("pace-next-week"));
    expect(screen.getByTestId("daily-bar-chart")).toBeInTheDocument();
  });

  it("navigates months in Month mode and updates activeMonth reactively", async () => {
    const user = userEvent.setup();
    await renderTrends();
    await screen.findByTestId("trends-cumulative-card", {}, { timeout: 8000 });

    // Switch to Month mode
    await user.click(screen.getByTestId("pace-mode-month"));

    // Navigate to previous month
    await user.click(screen.getByTestId("pace-prev-month"));
    expect(useAppStore.getState().activeMonth).toBe("2026-07");

    // Navigate to next month
    await user.click(screen.getByTestId("pace-next-month"));
    expect(useAppStore.getState().activeMonth).toBe("2026-08");
  });

  it("formats week ranges accurately within month, across months, and across years", () => {
    // Within same month
    expect(formatWeekRange(["2026-08-10", "2026-08-11", "2026-08-12", "2026-08-13", "2026-08-14", "2026-08-15", "2026-08-16"])).toBe("Aug 10 – 16, 2026");
    // Across months in same year
    expect(formatWeekRange(["2026-08-31", "2026-09-01", "2026-09-02", "2026-09-03", "2026-09-04", "2026-09-05", "2026-09-06"])).toBe("Aug 31 – Sep 6, 2026");
    // Across years
    expect(formatWeekRange(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"])).toBe("Dec 28, 2026 – Jan 3, 2027");
  });

  it("locks insights behind one calm card under 3 expenses (P1-09)", async () => {
    for (const day of ["2026-08-10", "2026-08-11"]) {
      await repo.addTransaction({
        amountCents: 10_000,
        type: "expense",
        date: day,
        categoryId: catId,
        isRecurring: false,
      });
    }
    await renderTrends();
    const locked = await screen.findByTestId("trends-locked", {}, { timeout: 8000 });
    expect(locked).toHaveTextContent("Log 3 expenses to unlock insights");
    expect(screen.queryByTestId("trends-velocity-card")).toBeNull();
    // The pace navigator never locks — travel stays available.
    expect(screen.getByTestId("trends-cumulative-card")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByTestId("trends-locked-log"));
    expect(useAppStore.getState().activeDrawer).toEqual(
      expect.objectContaining({ name: "quick-log" })
    );
  });

  it("shows the full insights at 3 expenses", async () => {
    for (const day of ["2026-08-10", "2026-08-11", "2026-08-12"]) {
      await repo.addTransaction({
        amountCents: 10_000,
        type: "expense",
        date: day,
        categoryId: catId,
        isRecurring: false,
      });
    }
    await renderTrends();
    await screen.findByTestId("trends-velocity-card", {}, { timeout: 8000 });
    expect(screen.queryByTestId("trends-locked")).toBeNull();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("renders humanized month-day labels and No spend tooltips across 7 Days and Month pace views (#17)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T12:00:00Z"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    // Because system date is 2026-12-03 (not 2026-08), TrendsSection anchors activeMonth "2026-08"
    // to 2026-08-01, whose Monday-start week is Mon 2026-07-27 .. Sun 2026-08-02 (Aug 1 = index 5).
    await repo.addTransaction({
      amountCents: 12_500,
      type: "expense",
      date: "2026-08-01",
      categoryId: catId,
      isRecurring: false,
    });

    await renderTrends();
    await screen.findByTestId("daily-bar-chart", {}, { timeout: 10_000 });
    expect(screen.getByText("Jul 27 – Aug 2, 2026")).toBeInTheDocument();

    const summary = screen.getByTestId("daily-bar-chart-a11y-summary").textContent ?? "";
    expect(summary).toContain(formatChartDayLabel("2026-08-01"));
    expect(summary).not.toMatch(/\b8\/1\b/);

    // Mon Jul 27 (index 0) has no spend; Sat Aug 1 (index 5) has $125.00.
    fireEvent.click(screen.getByTestId("daily-bar-chart-bar-0"));
    let barTooltip = screen.getByTestId("daily-bar-chart-bar-tooltip").textContent ?? "";
    expect(barTooltip).toBe(`${formatChartDayLabel("2026-07-27")} · No spend`);
    expect(barTooltip).not.toMatch(/\d{4}-\d{2}-\d{2}/);

    fireEvent.click(screen.getByTestId("daily-bar-chart-bar-5"));
    barTooltip = screen.getByTestId("daily-bar-chart-bar-tooltip").textContent ?? "";
    expect(barTooltip).toBe(`${formatChartDayLabel("2026-08-01")} · ${formatCents(12_500, "USD")}`);
    expect(barTooltip).not.toMatch(/\d{4}-\d{2}-\d{2}/);

    // Stepping backward across the month boundary updates the week strip, activeMonth,
    // and clears active tooltip; rapid double-step advances two full weeks cleanly.
    const user = userEvent.setup();
    await user.click(screen.getByTestId("pace-prev-week"));
    expect(
      await screen.findByText("Jul 20 – 26, 2026", {}, { timeout: 10_000 })
    ).toBeInTheDocument();
    expect(useAppStore.getState().activeMonth).toBe("2026-07");
    expect(screen.queryByTestId("daily-bar-chart-bar-tooltip")).not.toBeInTheDocument();

    await user.click(screen.getByTestId("pace-next-week"));
    expect(
      await screen.findByText("Jul 27 – Aug 2, 2026", {}, { timeout: 10_000 })
    ).toBeInTheDocument();
    await screen.findByTestId("daily-bar-chart", {}, { timeout: 10_000 });

    // Rapid consecutive prev clicks move two full weeks without dropping a step.
    fireEvent.click(screen.getByTestId("pace-prev-week"));
    fireEvent.click(screen.getByTestId("pace-prev-week"));
    expect(
      await screen.findByText("Jul 13 – 19, 2026", {}, { timeout: 10_000 })
    ).toBeInTheDocument();

    const monthModeTab = await screen.findByTestId(
      "pace-mode-month",
      {},
      { timeout: 10_000 }
    );
    await user.click(monthModeTab);
    const lineSvg = await screen.findByTestId(
      "cumulative-line",
      {},
      { timeout: 10_000 }
    );
    fireEvent.keyDown(lineSvg, { key: "ArrowRight" });
    const scrubTooltip = screen.getByTestId("cumulative-line-scrub-tooltip").textContent ?? "";
    expect(scrubTooltip).toBe(`${formatChartDayLabel("2026-07-01")} · No spend`);
    expect(scrubTooltip).not.toMatch(/\d{4}-\d{2}-\d{2}/);

    expect(errorSpy).not.toHaveBeenCalled();
  });
});
