import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TrendsSection } from "./TrendsSection";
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
    await renderTrends();
    await screen.findByTestId("trends-velocity-card", {}, { timeout: 8000 });
    expect(screen.getByTestId("velocity-bars-value-weekday")).toHaveTextContent(
      formatCents(0, "USD")
    );
    expect(screen.getByTestId("velocity-bars-value-weekend")).toHaveTextContent(
      formatCents(0, "USD")
    );
    expect(screen.getByTestId("peak-days-empty")).toBeInTheDocument();
  });

  it("tap bar ⇄ highlight peak entry sync both directions", async () => {
    // Seed two peaks: Mon 2026-08-10 ($300, weekday) and Sat 2026-08-15 ($500, weekend)
    await repo.addTransaction({ amountCents: 30_000, type: "expense", date: "2026-08-10", categoryId: catId, isRecurring: false });
    await repo.addTransaction({ amountCents: 50_000, type: "expense", date: "2026-08-15", categoryId: catId, isRecurring: false });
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
    await renderTrends();
    await screen.findByTestId("trends-velocity-card", {}, { timeout: 8000 });
    const weekdayFill = screen.getByTestId("velocity-bars-fill-weekday");
    expect(weekdayFill.style.transform).toMatch(/scaleY\(/);
    expect(weekdayFill.style.transformOrigin).toBe("bottom");
  });
});
