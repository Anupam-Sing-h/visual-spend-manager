import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";

// CalendarHome's drawers use the router once mounted (P0-04 spec).
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));
import { KpiCard, KPI_COLLAPSED_KEY } from "./KpiCard";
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
  await repo.updateSettings({ currencyCode: "USD" });
  useAppStore.setState({ activeMonth: MONTH, activeDate: TODAY });
  // Isolate the persisted KPI toggle: every spec starts from the
  // fresh-install default unless it writes the key explicitly.
  window.localStorage.clear();
});

/**
 * The card boots collapsed (RC6-04); specs asserting expanded content
 * expand through the real toggle first — same gesture a user makes.
 */
async function renderExpandedKpi(yearMonth: string = MONTH) {
  const user = userEvent.setup();
  render(<KpiCard yearMonth={yearMonth} todayIso={TODAY} />);
  await user.click(screen.getByTestId("kpi-collapse-toggle"));
  expect(screen.getByTestId("kpi-collapse-toggle")).toHaveAccessibleName("Collapse KPI card");
}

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

  it("calendar home merges the month title and stepper into one dense header row", async () => {
    // Seed view prefs BEFORE mount: CalendarHome hydrates the store from
    // localStorage on mount (P0-04 pattern) — otherwise the real today wins.
    window.localStorage.setItem(
      "auraspend-view-prefs",
      JSON.stringify({ activeMonth: MONTH, activeDate: TODAY, viewMode: "month" })
    );
    const { default: CalendarHome } = await import("./CalendarHome");
    const { StorageProvider } = await import(
      "@/components/providers/StorageProvider"
    );
    render(
      <StorageProvider repository={repo}>
        <CalendarHome />
      </StorageProvider>
    );
    // P2-11: the month label IS the page heading — no separate title row.
    expect(
      await screen.findByRole("heading", { name: "August 2026" })
    ).toBeInTheDocument();
    // Stepper keeps its chrome + behavior in the dense row.
    expect(screen.getByTestId("month-header")).toBeInTheDocument();
    expect(screen.getByTestId("month-prev")).toBeInTheDocument();
    expect(screen.getByTestId("month-next")).toBeInTheDocument();
  });

  it("calendar header follows the dense order: month stepper, then tabs", async () => {
    // Same hydration seed as above — the suite beforeEach clears storage.
    window.localStorage.setItem(
      "auraspend-view-prefs",
      JSON.stringify({ activeMonth: MONTH, activeDate: TODAY, viewMode: "month" })
    );
    const { default: CalendarHome } = await import("./CalendarHome");
    const { StorageProvider } = await import(
      "@/components/providers/StorageProvider"
    );
    const { container } = render(
      <StorageProvider repository={repo}>
        <CalendarHome />
      </StorageProvider>
    );
    const header = container.querySelector('[data-testid="calendar-header"]');
    expect(header).not.toBeNull();
    // P2-11: exactly one h1 (the month) lives inside the stepper pill.
    await screen.findByRole("heading", { name: "August 2026" });
    const headings = header!.querySelectorAll("h1");
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("August 2026");
    const order = ["month-header", "mode-toggle"].map((id) =>
      Array.prototype.indexOf.call(
        header!.querySelectorAll("h1, [data-testid]"),
        header!.querySelector(`[data-testid="${id}"]`)
      )
    );
    expect(order[0]).toBeGreaterThan(-1);
    expect(order[1]).toBeGreaterThan(-1);
    expect(order[0]).toBeLessThan(order[1]);
  });

  it("uses the shared pill chrome (reports/categories parity)", () => {
    render(<MonthHeader />);
    const header = screen.getByTestId("month-header");
    const pill = header.firstElementChild;
    expect(pill).not.toBeNull();
    expect(pill!.className).toMatch(/rounded-full/);
    expect(pill!.className).toMatch(/border/);
    // Depth matches the SegmentedTabs pills: inset padding + shadow.
    expect(pill!.className).toMatch(/p-1/);
    expect(pill!.className).toMatch(/shadow-sm/);
    // Chevron buttons are true 44pt targets (min-h-11, P2-11).
    for (const id of ["month-prev", "month-next"]) {
      expect(screen.getByTestId(id).className).toMatch(/min-h-11/);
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

    await renderExpandedKpi();

    await waitFor(() =>
      expect(
        screen.getByText(formatCents(14250, "USD"), { selector: ".sr-only" })
      ).toBeInTheDocument()
    );
    expect(
      screen.getByText(formatCents(40000 - 14250, "USD"), { selector: ".sr-only" })
    ).toBeInTheDocument();

    // Projection: round(14250 × 31 / 14) = 31554
    expect(
      screen
        .getByText(formatCents(31554, "USD"), { selector: ".sr-only" })
        .closest("[data-projected-status]")
    ).toHaveAttribute("data-projected-status", "warn");
  });

  it("amber accent at exactly ≥75% projected usage", async () => {
    // projected = round(13600×31/14) = 30115 ≥ 30000 (75% of $400) → warn,
    // while spent itself (34%) stays ok — the two ladders are independent.
    await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: 40000 });
    await seedSpent(13600);
    await renderExpandedKpi();

    const projected = await waitFor(() =>
      screen.getByText(formatCents(Math.round((13600 * 31) / 14), "USD"), {
        selector: ".sr-only",
      })
    );
    expect(projected.closest("[data-projected-status]")).toHaveAttribute(
      "data-projected-status",
      "warn"
    );

    const spentEl = screen.getByText(formatCents(13600, "USD"), { selector: ".sr-only" });
    expect(spentEl.closest("[data-status]")).toHaveAttribute("data-status", "ok");
  });

  it("coral accent at ≥100% usage and bar caps at 100%", async () => {
    await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: 40000 });
    await seedSpent(45000); // over the cap already
    await renderExpandedKpi();

    const spentEl = await waitFor(() =>
      screen.getByText(formatCents(45000, "USD"), { selector: ".sr-only" })
    );
    expect(spentEl.closest("[data-status]")).toHaveAttribute("data-status", "over");

    const bar = screen.getByTestId("kpi-progress");
    expect(bar.style.width).toBe("100%");
    // Remaining goes negative and renders honestly
    // P0-05: overage reads as a positive "Over by" figure, not "-$50.00".
    expect(screen.getByText("Over by")).toBeInTheDocument();
    const overBy = screen.getByText("Over by").closest("div") as HTMLElement;
    expect(
      within(overBy).getByText(formatCents(5000, "USD"), { selector: ".sr-only" })
    ).toBeInTheDocument();
  });

  it("over-budget bar marks the spill with truthful aria (P2-05)", async () => {
    await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: 40000 });
    await seedSpent(45000); // 113% → over
    await renderExpandedKpi();

    const bar = await waitFor(() => screen.getByTestId("kpi-progress"));
    // Track caps at the physical 100%; the nub marks the spill.
    expect(bar.style.width).toBe("100%");
    expect(bar).toHaveAttribute("data-overflow", "true");
    expect(bar).toHaveAttribute("aria-valuenow", "113");
    expect(bar).toHaveAttribute("aria-valuemax", "113");
    expect(screen.getByTestId("kpi-progress-overflow")).toBeInTheDocument();
  });

  it("no budget configured → Remaining stays calm; projection still works", async () => {
    await seedSpent(5000);
    await renderExpandedKpi();

    await waitFor(() =>
      expect(
        screen.getByText(formatCents(5000, "USD"), { selector: ".sr-only" })
      ).toBeInTheDocument()
    );
    // Only Remaining collapses to an em-dash (no cap to subtract from).
    expect(screen.getAllByText("—")).toHaveLength(1);
    // Projection is budget-independent: round(5000×31/14) still renders.
    expect(
      screen
        .getByText(formatCents(Math.round((5000 * 31) / 14), "USD"), {
          selector: ".sr-only",
        })
        .closest("[data-projected-status]")
    ).toHaveAttribute("data-projected-status", "ok");
    expect(screen.getByText("No monthly budget set")).toBeInTheDocument();
    expect(screen.queryByTestId("kpi-progress")).not.toBeInTheDocument();
  });

  it("exactly at the month ceiling is coral at limit, never over by zero", async () => {
    await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: 40000 });
    await seedSpent(40000);
    await renderExpandedKpi();
    await waitFor(() => expect(screen.getByTestId("kpi-card").querySelector('[data-status="limit"]')).not.toBeNull());
    expect(screen.getAllByText("At limit").length).toBeGreaterThan(0);
    expect(screen.queryByText("Over by")).not.toBeInTheDocument();
    expect(screen.getByTestId("kpi-progress")).toHaveClass("bg-coral/70");
    expect(screen.getByRole("button", { name: "Manage month budget" })).toBeEnabled();
  });

  it("stored zero month cap is no budget context", async () => {
    await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: 0 });
    await seedSpent(5000);
    await renderExpandedKpi();
    await screen.findByText("No monthly budget set");
    expect(screen.queryByTestId("kpi-progress")).not.toBeInTheDocument();
    expect(screen.queryByTestId("kpi-daily-allowance")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Set August budget" })).toBeEnabled();
  });

  it("future months project zero until data exists (elapsed = 0)", async () => {
    useAppStore.setState({ activeMonth: "2026-09" });
    await repo.setMonthlyBudget({ monthYear: "2026-09", totalBudgetCapCents: 50000 });
    await renderExpandedKpi("2026-09");

    const projected = await waitFor(() => {
      const dd = screen
        .getByTestId("kpi-card")
        .querySelector("[data-projected-status]") as HTMLElement;
      return within(dd).getByText("$0.00");
    });
    expect(projected.closest("[data-projected-status]")).toHaveAttribute(
      "data-projected-status",
      "ok"
    );
  });

  it("store writes propagate live into the figures", async () => {
    await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: 40000 });
    await renderExpandedKpi();

    await waitFor(() =>
      expect(
        within(
          screen.getByTestId("kpi-card").querySelector("[data-status]") as HTMLElement
        ).getByText("$0.00")
      ).toBeInTheDocument()
    );

    await act(async () => {
      await seedSpent(1000);
    });
    await waitFor(() =>
      expect(
        screen.getByText(formatCents(1000, "USD"), { selector: ".sr-only" })
      ).toBeInTheDocument()
    );
  });

  it("boots collapsed into a slim summary banner, then expands and collapses back", async () => {
    const user = userEvent.setup();
    await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: 40000 });
    await seedSpent(14250);
    render(<KpiCard yearMonth={MONTH} todayIso={TODAY} />);

    // Fresh-install default: slim banner — total visible, details hidden.
    await waitFor(() =>
      expect(
        screen.getByText(formatCents(14250, "USD"), { selector: ".sr-only" })
      ).toBeInTheDocument()
    );
    expect(screen.queryByText("Remaining")).not.toBeInTheDocument();
    expect(screen.getByText("Spent:")).toBeInTheDocument();

    // Expand through the real toggle…
    await user.click(screen.getByTestId("kpi-collapse-toggle"));
    expect(screen.getByText("Remaining")).toBeInTheDocument();

    // …and collapse back.
    await user.click(screen.getByTestId("kpi-collapse-toggle"));
    expect(screen.queryByText("Remaining")).not.toBeInTheDocument();
    expect(screen.getByText("Spent:")).toBeInTheDocument();
  });

  it("persists the explicit toggle; a stored expand boots expanded", async () => {
    const user = userEvent.setup();
    await seedSpent(5000);
    render(<KpiCard yearMonth={MONTH} todayIso={TODAY} />);
    await waitFor(() =>
      expect(
        screen.getByText(formatCents(5000, "USD"), { selector: ".sr-only" })
      ).toBeInTheDocument()
    );

    await user.click(screen.getByTestId("kpi-collapse-toggle"));
    expect(window.localStorage.getItem(KPI_COLLAPSED_KEY)).toBe("expanded");
    expect(screen.getByText("Remaining")).toBeInTheDocument();

    await user.click(screen.getByTestId("kpi-collapse-toggle"));
    expect(window.localStorage.getItem(KPI_COLLAPSED_KEY)).toBe("collapsed");

    // A stored "expanded" boots straight into the full card.
    window.localStorage.setItem(KPI_COLLAPSED_KEY, "expanded");
    render(<KpiCard yearMonth={MONTH} todayIso={TODAY} />);
    await waitFor(() =>
      expect(screen.getAllByText("Remaining").length).toBeGreaterThan(0)
    );
  });

  it("calculates and renders dynamic daily burn allowance based on remaining budget and days", async () => {
    // MONTH = "2026-08", TODAY = "2026-08-14" (31 days in Aug, elapsed = 14, remaining = 18 days)
    // Budget $360.00 (36000 cents), spent $0 -> 36000 / 18 = 2000 cents = $20.00/day
    await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: 36000 });
    await renderExpandedKpi();

    const allowance = await waitFor(() => screen.getByTestId("kpi-daily-allowance"));
    expect(allowance).toHaveTextContent("Daily Allowance");
    expect(allowance).toHaveTextContent("$20.00/day");
  });
});

describe("KPI reference date (P0-04)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("projects from TODAY even when a past day is selected", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
    await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: 40000 });
    await seedSpent(14250);
    // Last session left Aug 3 selected (the bug: KPI treated it as "today").
    window.localStorage.setItem(
      "auraspend-view-prefs",
      JSON.stringify({ activeMonth: MONTH, activeDate: "2026-08-03", viewMode: "month" })
    );

    const { default: CalendarHome } = await import("./CalendarHome");
    const { StorageProvider } = await import("@/components/providers/StorageProvider");
    const user = userEvent.setup();
    render(
      <StorageProvider repository={repo}>
        <CalendarHome />
      </StorageProvider>
    );
    await waitFor(() => expect(useAppStore.getState().activeDate).toBe("2026-08-03"));
    await user.click(await screen.findByTestId("kpi-collapse-toggle"));

    // As of Aug 14: round(14250 × 31 / 14) = 31554. As of Aug 3 it would be
    // round(14250 × 31 / 3) = 147250.
    await waitFor(() =>
      expect(
        screen.getByTestId("kpi-card").querySelector("[data-projected-status]")?.textContent
      ).toMatch(/315\.54$/)
    );
    expect(screen.getByTestId("kpi-card").textContent).not.toMatch(/1,?472\.50/);
  });
});

describe("Over-budget language (P0-05)", () => {
  it("collapsed chip says how much is left, not a percent", async () => {
    await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: 40000 });
    await seedSpent(14250);
    render(<KpiCard yearMonth={MONTH} todayIso={TODAY} />);
    const chip = await screen.findByTestId("kpi-chip");
    await waitFor(() => expect(chip).toHaveTextContent(`${formatCents(25750, "USD")} left`));
    expect(chip.textContent).not.toMatch(/%/);
  });

  it("over budget: chip, remaining, allowance row and caption state the overage", async () => {
    await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: 40000 });
    await seedSpent(40518);
    render(<KpiCard yearMonth={MONTH} todayIso={TODAY} />);
    const over = `${formatCents(518, "USD")} over`;
    await waitFor(() => expect(screen.getByTestId("kpi-chip")).toHaveTextContent(over));

    await userEvent.setup().click(screen.getByTestId("kpi-collapse-toggle"));
    expect(screen.getByText("Over by")).toBeInTheDocument();
    const allowance = screen.getByTestId("kpi-daily-allowance");
    expect(allowance).toHaveTextContent("Over budget (18d left)");
    expect(allowance).toHaveTextContent(over);
    expect(allowance.textContent).not.toMatch(/\/day/);
    // Caption splits the amount across spans — assert on text content.
    expect(screen.getByTestId("kpi-card").textContent).toContain(`${over} budget`);
    expect(screen.queryByText(/100% of budget/)).toBeNull();
  });
});
