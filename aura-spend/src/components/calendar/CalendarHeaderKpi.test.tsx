import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { act } from "react";
import { KpiCard } from "./KpiCard";
import { MonthHeader } from "./MonthHeader";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useAppStore } from "@/stores/useAppStore";
import { formatCents } from "@/utils/money";

const TODAY = "2026-08-14"; // 14 of 31 days elapsed
const MONTH = "2026-08";

let repo: DexieRepository;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
  useAppStore.setState({ activeMonth: MONTH, activeDate: TODAY });
});

async function seedSpent(total: number): Promise<void> {
  const category = await repo.addCategoryNode({
    name: "Food",
    icon: "utensils",
    colorHex: "#34C759",
    parentId: null,
    orderIndex: 0,
  });
  await repo.addTransaction({
    amountCents: total,
    type: "expense",
    date: "2026-08-03",
    categoryId: category.id,
    isRecurring: false,
  });
}

describe("MonthHeader (S03-T04)", () => {
  it("renders the localized month title client-side", () => {
    render(<MonthHeader />);
    expect(screen.getByRole("heading", { name: "August 2026" })).toBeInTheDocument();
  });

  it("calendar home pairs the page heading with the stepper in one header row", async () => {
    const { default: CalendarHome } = await import("./CalendarHome");
    const { StorageProvider } = await import(
      "@/components/providers/StorageProvider"
    );
    render(
      <StorageProvider repository={repo}>
        <CalendarHome />
      </StorageProvider>
    );
    expect(
      screen.getByRole("heading", { name: "Calendar" })
    ).toBeInTheDocument();
    // Stepper keeps its chrome + behavior beside the heading.
    expect(screen.getByTestId("month-header")).toBeInTheDocument();
    expect(screen.getByTestId("month-prev")).toBeInTheDocument();
    expect(screen.getByTestId("month-next")).toBeInTheDocument();
  });

  it("uses the shared pill chrome (reports/categories parity)", () => {
    render(<MonthHeader />);
    const header = screen.getByTestId("month-header");
    const pill = header.firstElementChild;
    expect(pill).not.toBeNull();
    expect(pill!.className).toMatch(/rounded-full/);
    expect(pill!.className).toMatch(/border/);
    // Chevron buttons keep 40pt pill targets, not the old 44pt cards.
    for (const id of ["month-prev", "month-next"]) {
      expect(screen.getByTestId(id).className).toMatch(/min-h-10/);
    }
  });

  it("chevrons shift the live store month exactly ±1 across year boundaries", async () => {
    const user = userEvent.setup();
    render(<MonthHeader />);

    await user.click(screen.getByTestId("month-prev"));
    expect(useAppStore.getState().activeMonth).toBe("2026-07");

    // The component is store-driven: no re-render needed between taps —
    // rapid navigation composes correctly (stale-target regression proof).
    await user.click(screen.getByTestId("month-next"));
    expect(useAppStore.getState().activeMonth).toBe(MONTH);

    await user.click(screen.getByTestId("month-next"));
    expect(useAppStore.getState().activeMonth).toBe("2026-09");

    act(() => useAppStore.setState({ activeMonth: "2026-12" }));
    await user.click(screen.getByTestId("month-next"));
    expect(useAppStore.getState().activeMonth).toBe("2027-01");
  });

  it("keyboard arrows navigate without leaving the route (I14)", async () => {
    const user = userEvent.setup();
    render(<MonthHeader />);
    await user.tab(); // focus prev button
    await user.keyboard("{ArrowRight}");
    expect(useAppStore.getState().activeMonth).toBe("2026-09");
  });

  it("month switch persists the view pref pair (FR-CAL-06 round trip)", async () => {
    const user = userEvent.setup();
    render(<MonthHeader />);
    await user.click(screen.getByTestId("month-next"));
    const raw = JSON.parse(localStorage.getItem("auraspend-view-prefs") ?? "{}");
    expect(raw.activeMonth).toBe("2026-09");
  });
});

describe("KpiCard (S03-T04)", () => {
  it("renders Spent / Remaining / Projected EOM reconciled to integer math", async () => {
    // $400 cap; $142.50 spent by Aug 14.
    await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: 40000 });
    await seedSpent(14250);

    render(<KpiCard yearMonth={MONTH} todayIso={TODAY} />);

    await waitFor(() =>
      expect(screen.getByText(formatCents(14250, "USD"))).toBeInTheDocument()
    );
    expect(screen.getByText(formatCents(40000 - 14250, "USD"))).toBeInTheDocument();

    // Projection: round(14250 × 31 / 14) = 31554
    expect(screen.getByText(formatCents(31554, "USD"))).toHaveAttribute(
      "data-projected-status",
      "warn"
    );
  });

  it("amber accent at exactly ≥75% projected usage", async () => {
    // projected = round(13600×31/14) = 30115 ≥ 30000 (75% of $400) → warn,
    // while spent itself (34%) stays ok — the two ladders are independent.
    await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: 40000 });
    await seedSpent(13600);
    render(<KpiCard yearMonth={MONTH} todayIso={TODAY} />);

    const projected = await waitFor(() =>
      screen.getByText(formatCents(Math.round((13600 * 31) / 14), "USD"))
    );
    expect(projected).toHaveAttribute("data-projected-status", "warn");

    const spentEl = screen.getByText(formatCents(13600, "USD"));
    expect(spentEl).toHaveAttribute("data-status", "ok");
  });

  it("coral accent at ≥100% usage and bar caps at 100%", async () => {
    await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: 40000 });
    await seedSpent(45000); // over the cap already
    render(<KpiCard yearMonth={MONTH} todayIso={TODAY} />);

    const spentEl = await waitFor(() => screen.getByText(formatCents(45000, "USD")));
    expect(spentEl).toHaveAttribute("data-status", "over");

    const bar = screen.getByTestId("kpi-progress");
    expect(bar.style.width).toBe("100%");
    // Remaining goes negative and renders honestly
    expect(screen.getByText(formatCents(-5000, "USD"))).toBeInTheDocument();
  });

  it("no budget configured → Remaining stays calm; projection still works", async () => {
    await seedSpent(5000);
    render(<KpiCard yearMonth={MONTH} todayIso={TODAY} />);

    await waitFor(() =>
      expect(screen.getByText(formatCents(5000, "USD"))).toBeInTheDocument()
    );
    // Only Remaining collapses to an em-dash (no cap to subtract from).
    expect(screen.getAllByText("—")).toHaveLength(1);
    // Projection is budget-independent: round(5000×31/14) still renders.
    expect(
      screen.getByText(formatCents(Math.round((5000 * 31) / 14), "USD"))
    ).toHaveAttribute("data-projected-status", "ok");
    expect(screen.getByText("No monthly budget set")).toBeInTheDocument();
    expect(screen.queryByTestId("kpi-progress")).not.toBeInTheDocument();
  });

  it("future months project zero until data exists (elapsed = 0)", async () => {
    useAppStore.setState({ activeMonth: "2026-09" });
    await repo.setMonthlyBudget({ monthYear: "2026-09", totalBudgetCapCents: 50000 });
    render(<KpiCard yearMonth="2026-09" todayIso={TODAY} />);

    const projected = await waitFor(() =>
      screen.getByText("$0.00", { selector: "[data-projected-status]" })
    );
    expect(projected).toHaveAttribute("data-projected-status", "ok");
  });

  it("store writes propagate live into the figures", async () => {
    await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: 40000 });
    render(<KpiCard yearMonth={MONTH} todayIso={TODAY} />);

    await waitFor(() =>
      expect(
        screen.getByText("$0.00", { selector: "[data-status]" })
      ).toBeInTheDocument()
    );

    await act(async () => {
      await seedSpent(1000);
    });
    await waitFor(() =>
      expect(screen.getByText(formatCents(1000, "USD"))).toBeInTheDocument()
    );
  });

  it("collapse toggle collapses the card into a slim summary banner and expands back", async () => {
    const user = userEvent.setup();
    await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: 40000 });
    await seedSpent(14250);
    render(<KpiCard yearMonth={MONTH} todayIso={TODAY} />);

    await waitFor(() =>
      expect(screen.getByText(formatCents(14250, "USD"))).toBeInTheDocument()
    );
    expect(screen.getByText("Remaining")).toBeInTheDocument();

    const collapseBtn = screen.getByTestId("kpi-collapse-toggle");
    await user.click(collapseBtn);

    // In collapsed mode, detailed dl items collapse, but summary remains visible
    expect(screen.queryByText("Remaining")).not.toBeInTheDocument();
    expect(screen.getByText("Spent:")).toBeInTheDocument();

    // Expand back
    await user.click(screen.getByTestId("kpi-collapse-toggle"));
    expect(screen.getByText("Remaining")).toBeInTheDocument();
  });

  it("calculates and renders dynamic daily burn allowance based on remaining budget and days", async () => {
    // MONTH = "2026-08", TODAY = "2026-08-14" (31 days in Aug, elapsed = 14, remaining = 18 days)
    // Budget $360.00 (36000 cents), spent $0 -> 36000 / 18 = 2000 cents = $20.00/day
    await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: 36000 });
    render(<KpiCard yearMonth={MONTH} todayIso={TODAY} />);

    const allowance = await waitFor(() => screen.getByTestId("kpi-daily-allowance"));
    expect(allowance).toHaveTextContent("Daily Allowance");
    expect(allowance).toHaveTextContent("$20.00/day");
  });
});
