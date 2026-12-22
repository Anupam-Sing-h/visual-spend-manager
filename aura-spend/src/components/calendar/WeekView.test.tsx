import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
}));
const copyTextMock = vi.hoisted(() =>
  vi.fn<(text: string) => Promise<boolean>>(async () => true)
);
vi.mock("@/lib/clipboard", () => ({ copyText: copyTextMock }));
const toastMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/toast", () => ({ toast: toastMock }));
import { CalendarModeToggle } from "./CalendarModeToggle";
import { DayTimeline } from "./DayTimeline";
import { WeekStrip } from "./WeekStrip";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useAppStore } from "@/stores/useAppStore";
import { formatCents } from "@/utils/money";

const TODAY = "2026-08-14"; // Friday of the Aug 10–16 week
const LONG_CATEGORY =
  "Software Subscriptions and Cloud Services for Enterprise Clients";

let repo: DexieRepository;
vi.mock("@/components/providers/StorageProvider", () => ({
  useRepository: () => async () => repo,
}));

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
  await repo.updateSettings({ currencyCode: "USD" });
  useAppStore.setState({
    activeMonth: TODAY.slice(0, 7),
    activeDate: TODAY,
    viewMode: "week",
  });
});

async function seedCategory(name: string, icon: string, colorHex: string) {
  return repo.addCategoryNode({
    name,
    icon,
    colorHex,
    parentId: null,
    orderIndex: 0,
  });
}

describe("WeekStrip (S03-T05)", () => {
  it("renders exactly the 7 Monday-start days of the activeDate's week", () => {
    render(<WeekStrip todayIso={TODAY} />);
    const cells = screen.getAllByTestId("week-day");
    expect(cells).toHaveLength(7);
    expect(screen.getByRole("tablist", { name: "Week days" }).className).toContain(
      "gap-0.5"
    );
    for (const cell of cells) {
      expect(cell.className).toContain("min-w-0");
    }
    expect(cells[0]).toHaveAttribute("data-iso-date", "2026-08-10");
    expect(cells[6]).toHaveAttribute("data-iso-date", "2026-08-16");
    // Selected day is marked.
    expect(
      cells.find((c) => c.getAttribute("data-iso-date") === TODAY)
    ).toHaveAttribute("aria-selected", "true");
  });

  it("day-total badges match the daily summary map exactly", async () => {
    const category = await seedCategory("Food", "utensils", "#34C759");
    await repo.addTransaction({
      amountCents: 650,
      type: "expense",
      date: "2026-08-14",
      categoryId: category.id,
      isRecurring: false,
    });
    await repo.addTransaction({
      amountCents: 1800,
      type: "expense",
      date: "2026-08-14",
      categoryId: category.id,
      isRecurring: false,
    });
    await repo.addTransaction({
      amountCents: 21000,
      type: "expense",
      date: "2026-08-11",
      categoryId: category.id,
      isRecurring: false,
    });

    render(<WeekStrip todayIso={TODAY} />);

    const friday = await waitFor(() => {
      const cell = screen
        .getAllByTestId("week-day")
        .find((c) => c.getAttribute("data-iso-date") === "2026-08-14");
      expect(cell?.textContent).toContain("$24"); // 2450¢ compact badge
      return cell!;
    });
    void friday;
    const tuesday = screen
      .getAllByTestId("week-day")
      .find((c) => c.getAttribute("data-iso-date") === "2026-08-11");
    expect(tuesday!.textContent).toContain("$210");

    // Zero/absent days stay calm.
    const wednesday = screen
      .getAllByTestId("week-day")
      .find((c) => c.getAttribute("data-iso-date") === "2026-08-12");
    expect(wednesday!.textContent).toContain("—");
  });

  it("tapping a day writes activeDate (two-way sync with month view)", async () => {
    const user = userEvent.setup();
    render(<WeekStrip todayIso={TODAY} />);

    await user.click(
      screen
        .getAllByTestId("week-day")
        .find((c) => c.getAttribute("data-iso-date") === "2026-08-11")!
    );

    const state = useAppStore.getState();
    expect(state.activeDate).toBe("2026-08-11");
    expect(state.activeMonth).toBe("2026-08"); // realigned consistently
  });

  it("week arrows shift by 7 days across month edges and persist the pair", async () => {
    const user = userEvent.setup();
    render(<WeekStrip todayIso={TODAY} />);

    await user.click(screen.getByTestId("week-next"));
    expect(useAppStore.getState().activeDate).toBe("2026-08-21");

    await user.click(screen.getByTestId("week-prev"));
    await user.click(screen.getByTestId("week-prev"));
    expect(useAppStore.getState().activeDate).toBe("2026-08-07");

    const raw = JSON.parse(localStorage.getItem("auraspend-view-prefs") ?? "{}");
    expect(raw.activeDate).toBe("2026-08-07");
    expect(raw.activeMonth).toBe("2026-08");
  });

  it("today carries the accent marker inside the strip", () => {
    render(<WeekStrip todayIso={TODAY} />);
    const today = screen
      .getAllByTestId("week-day")
      .find((c) => c.getAttribute("data-iso-date") === TODAY)!;
    expect(today.textContent).toContain("14");
  });

  it("renders calm week milestone badge when spending is within daily cap", async () => {
    // Budget $310.00 (31000 cents) in Aug (31 days -> $10/day)
    await repo.setMonthlyBudget({ monthYear: "2026-08", totalBudgetCapCents: 31000 });
    const category = await seedCategory("Food", "utensils", "#34C759");
    await repo.addTransaction({
      amountCents: 500, // $5.00 <= $10.00 daily cap
      type: "expense",
      date: "2026-08-14",
      categoryId: category.id,
      isRecurring: false,
    });

    render(<WeekStrip todayIso={TODAY} />);
    const badge = await waitFor(() => screen.getByTestId("calm-week-badge"));
    expect(badge).toHaveTextContent("Calm Week — On Track");
    expect(badge.textContent).not.toMatch(/\p{Emoji_Presentation}/u);
  });
});

describe("CalendarModeToggle (S03-T05)", () => {
  it("switches modes and persists the choice for reload restore", async () => {
    const user = userEvent.setup();
    useAppStore.setState({ viewMode: "month" });
    render(<CalendarModeToggle />);

    expect(screen.getByTestId("mode-month")).toHaveAttribute("aria-selected", "true");

    await user.click(screen.getByTestId("mode-week"));
    expect(useAppStore.getState().viewMode).toBe("week");
    expect(screen.getByTestId("mode-week")).toHaveAttribute("aria-selected", "true");

    const raw = JSON.parse(localStorage.getItem("auraspend-view-prefs") ?? "{}");
    expect(raw.viewMode).toBe("week");
  });

  it("state round-trip: month ⇄ week ⇄ month keeps the same selected day", async () => {
    useAppStore.setState({ viewMode: "month" });
    render(
      <>
        <CalendarModeToggle />
        <WeekStrip todayIso={TODAY} />
      </>
    );
    const user = userEvent.setup();

    await user.click(screen.getByTestId("mode-week"));
    await user.click(screen.getByTestId("week-next")); // move within week mode
    const moved = useAppStore.getState().activeDate;
    expect(moved).not.toBeNull();

    await user.click(screen.getByTestId("mode-month"));
    act(() => useAppStore.getState().setActiveDate(moved!)); // month grid taps a day
    await user.click(screen.getByTestId("mode-week"));

    // Strip re-centers on the SAME date month view selected.
    const selected = screen
      .getAllByTestId("week-day")
      .find((c) => c.getAttribute("aria-selected") === "true");
    expect(selected).toHaveAttribute("data-iso-date", moved!);
  });
});

describe("DayTimeline (S03-T05)", () => {
  it("renders rows chronologically with category badge, note preview and time", async () => {
    const food = await seedCategory("Food & Dining", "utensils", "#34C759");
    const transit = await seedCategory("Transit", "bus", "#007AFF");
    await repo.addTransaction({
      amountCents: 650,
      type: "expense",
      date: TODAY,
      time: "08:15",
      note: "Blue Bottle pour-over",
      categoryId: food.id,
      isRecurring: false,
    });
    await repo.addTransaction({
      amountCents: 275,
      type: "expense",
      date: TODAY,
      time: "09:40",
      note: "Subway ride",
      categoryId: transit.id,
      isRecurring: false,
    });

    render(<DayTimeline />);
    const rows = await waitFor(() => {
      const found = screen.getAllByTestId("timeline-row");
      expect(found).toHaveLength(2);
      return found;
    });

    expect(rows[0]).toHaveTextContent("Blue Bottle pour-over");
    expect(rows[0]).toHaveTextContent("08:15");
    expect(rows[1]).toHaveTextContent("Subway ride");
    expect(rows[1]).toHaveTextContent("09:40");
  }, 20000);

  it("keeps long category titles and exact amounts in the shared row layout", async () => {
    const category = await seedCategory(LONG_CATEGORY, "briefcase", "#007AFF");
    await repo.addTransaction({
      amountCents: 99999999999,
      type: "expense",
      date: TODAY,
      categoryId: category.id,
      isRecurring: false,
    });
    await repo.addTransaction({
      amountCents: 123456,
      type: "expense",
      date: TODAY,
      time: "09:40",
      note: "Annual renewal",
      categoryId: category.id,
      isRecurring: false,
    });

    render(<DayTimeline />);
    const rows = await waitFor(() => {
      const found = screen.getAllByTestId("timeline-row");
      expect(found).toHaveLength(2);
      return found;
    });

    expect(rows[0]!.querySelectorAll(".row-title")).toHaveLength(2);
    expect(rows[0]!.querySelector(".row-amount")).toHaveTextContent(
      "$999,999,999.99",
    );
    expect(rows[0]!).toHaveAccessibleName(new RegExp(LONG_CATEGORY));
    expect(rows[1]!).toHaveTextContent("Annual renewal");
    expect(rows[1]!).toHaveTextContent(LONG_CATEGORY);
    expect(rows[1]!.querySelector(".row-amount")).toHaveTextContent("$1,234.56");
  }, 20000);

  it("header total reconciles with the repository summary exactly", async () => {
    const category = await seedCategory("Food & Dining", "utensils", "#34C759");
    await repo.addTransaction({
      amountCents: 14250,
      type: "expense",
      date: TODAY,
      categoryId: category.id,
      isRecurring: false,
    });
    await repo.addTransaction({
      amountCents: 650,
      type: "expense",
      date: TODAY,
      categoryId: category.id,
      isRecurring: false,
    });

    render(<DayTimeline />);
    // Sign renders outside <Money>; assert on the header's full text.
    const exact = await waitFor(() =>
      screen.getByText(formatCents(14900, "USD"), { selector: ".sr-only" })
    );
    expect(exact.closest("header")!.textContent).toMatch(/−.*149\.00/);
  });

  it("income rows are visually distinguished and offset the header total", async () => {
    const category = await seedCategory("Gifts", "gift", "#AF52DE");
    await repo.addTransaction({
      amountCents: 5000,
      type: "expense",
      date: TODAY,
      categoryId: category.id,
      isRecurring: false,
    });
    await repo.addTransaction({
      amountCents: 120000,
      type: "income",
      date: TODAY,
      categoryId: category.id,
      isRecurring: false,
    });

    render(<DayTimeline />);

    const incomeRow = await waitFor(() =>
      screen.getAllByTestId("timeline-row").find((row) => row.textContent!.includes("+"))
    );
    expect(incomeRow).toBeDefined();
    // Net header: income 120000 − expense 5000 = +115000 → net inflow.
    const netExact = screen.getByText(formatCents(115000, "USD"), {
      selector: ".sr-only",
    });
    expect(netExact.closest("header")!.textContent).toMatch(/\+.*1,150\.00/);
  });

  it("empty day shows the calm placeholder with its own CTA (FR-WEEK-03)", async () => {
    render(<DayTimeline />);
    const cta = await waitFor(() => screen.getByTestId("timeline-empty-cta"));
    expect(screen.getByText(/Nothing logged this day/i)).toBeInTheDocument();
    // P1-09: stroke-icon composition above the copy.
    expect(screen.getByTestId("timeline-empty-icon")).toBeInTheDocument();

    // The placeholder CTA prefills Quick-Log with THIS day.
    await act(async () => {
      cta.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(useAppStore.getState().activeDrawer).toEqual({
      name: "quick-log",
      prefillDate: TODAY,
    });
  });

  it("empty day offers the ledger link beside the Log CTA (RC6-03 parity)", async () => {
    pushMock.mockClear();
    const user = userEvent.setup();
    render(<DayTimeline />);
    const ledgerLink = await waitFor(() =>
      screen.getByTestId("timeline-empty-ledger")
    );
    expect(ledgerLink).toHaveTextContent("View full ledger");
    await user.click(ledgerLink);
    expect(pushMock).toHaveBeenCalledWith("/ledger");
  });

  it("populated day offers the ledger button below Add Expense (RC6-03 parity)", async () => {
    pushMock.mockClear();
    const user = userEvent.setup();
    const category = await seedCategory("Food & Dining", "utensils", "#34C759");
    await repo.addTransaction({
      amountCents: 650,
      type: "expense",
      date: TODAY,
      categoryId: category.id,
      isRecurring: false,
    });

    render(<DayTimeline />);
    const ledgerBtn = await waitFor(() =>
      screen.getByTestId("timeline-view-ledger")
    );
    await user.click(ledgerBtn);
    expect(pushMock).toHaveBeenCalledWith("/ledger");
  });

  describe("copy (P2-01 redirect)", () => {
    beforeEach(() => {
      copyTextMock.mockClear();
      copyTextMock.mockResolvedValue(true);
      toastMock.mockClear();
    });

    async function seedTwoExpenses() {
      const food = await seedCategory("Food & Dining", "utensils", "#34C759");
      const transit = await seedCategory("Transit", "bus", "#007AFF");
      await repo.addTransaction({
        amountCents: 650,
        type: "expense",
        date: TODAY,
        time: "08:15",
        note: "Blue Bottle pour-over",
        categoryId: food.id,
        isRecurring: false,
      });
      await repo.addTransaction({
        amountCents: 275,
        type: "expense",
        date: TODAY,
        time: "09:40",
        note: "Subway ride",
        categoryId: transit.id,
        isRecurring: false,
      });
    }

    it("header copy writes the day summary (subtotals + total)", async () => {
      const user = userEvent.setup();
      await seedTwoExpenses();
      render(<DayTimeline />);

      await user.click(
        await waitFor(() => screen.getByTestId("timeline-copy-day"))
      );

      const copied = copyTextMock.mock.calls[0]![0];
      expect(copied).toContain("Food & Dining · $6.50");
      expect(copied).toContain("Transit · $2.75");
      expect(copied).toContain("Total spent · $9.25");
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith("Copied day summary")
      );
    });

    it("row deletion requires confirmation, updates totals and supports exact Undo", async () => {
      const user = userEvent.setup();
      await seedTwoExpenses();
      const snapshot = await repo.getTransactionsByDate(TODAY);
      render(<DayTimeline />);
      const buttons = await waitFor(() => screen.getAllByTestId("timeline-delete"));
      expect(buttons).toHaveLength(2);
      expect(screen.queryByTestId("timeline-copy")).not.toBeInTheDocument();
      await user.click(buttons[0]!);
      expect(await repo.getTransactionsByDate(TODAY)).toEqual(snapshot);
      await user.click(screen.getByRole("button", { name: "Keep it" }));
      expect(await repo.getTransactionsByDate(TODAY)).toEqual(snapshot);
      expect(buttons[0]).toHaveFocus();
      await user.click(buttons[0]!);
      await user.click(screen.getByRole("button", { name: "Confirm delete" }));
      await waitFor(async () => expect(await repo.getTransactionsByDate(TODAY)).toHaveLength(1), { timeout: 10000 });
      await waitFor(() => expect(screen.getAllByTestId("timeline-delete")).toHaveLength(1), { timeout: 10000 });
      expect(screen.getByRole("heading", { level: 3 }).closest("header")!.textContent).toContain("2.75");
      const call = toastMock.mock.calls.find(([message]) => message === "Expense deleted")!;
      expect(call[1].duration).toBe(5000);
      await act(async () => { call[1].action.onClick(); });
      await waitFor(async () => {
        const restored = await repo.getTransactionsByDate(TODAY);
        expect(restored.map(({ version, updatedAt, ...row }) => { void version; void updatedAt; return row; }))
          .toEqual(snapshot.map(({ version, updatedAt, ...row }) => { void version; void updatedAt; return row; }));
      }, { timeout: 10000 });
      await waitFor(() => expect(screen.getAllByTestId("timeline-delete")).toHaveLength(2), { timeout: 10000 });
      expect(copyTextMock).not.toHaveBeenCalled();
    });

    it("only one row confirms at a time and editing remains available", async () => {
      const user = userEvent.setup();
      await seedTwoExpenses();
      const transactions = await repo.getTransactionsByDate(TODAY);
      render(<DayTimeline />);
      const buttons = await waitFor(() => screen.getAllByTestId("timeline-delete"));
      await user.click(buttons[0]!);
      await user.click(buttons[1]!);
      expect(screen.getAllByRole("button", { name: "Confirm delete" })).toHaveLength(1);
      expect(buttons[0]).toHaveAttribute("aria-expanded", "false");
      expect(buttons[1]).toHaveAttribute("aria-expanded", "true");
      await user.keyboard("{Escape}");
      expect(screen.queryByRole("button", { name: "Confirm delete" })).not.toBeInTheDocument();
      expect(await repo.getTransactionsByDate(TODAY)).toEqual(transactions);
      await user.click(screen.getAllByTestId("timeline-row")[0]!);
      expect(useAppStore.getState().activeDrawer?.name).toBe("edit-transaction");
    });

    it("changing the selected day clears pending confirmation", async () => {
      const user = userEvent.setup();
      await seedTwoExpenses();
      render(<DayTimeline />);
      await user.click((await waitFor(() => screen.getAllByTestId("timeline-delete")))[0]!);
      act(() => useAppStore.getState().setActiveDate("2026-08-15"));
      await waitFor(() => expect(screen.queryByRole("button", { name: "Confirm delete" })).not.toBeInTheDocument());
      act(() => useAppStore.getState().setActiveDate(TODAY));
      await waitFor(() => expect(screen.getAllByTestId("timeline-delete").length).toBeGreaterThan(0));
      expect(screen.queryByRole("button", { name: "Confirm delete" })).not.toBeInTheDocument();
    });

    it("empty day shows no copy affordances", async () => {
      render(<DayTimeline />);
      await waitFor(() => screen.getByTestId("timeline-empty-cta"));
      expect(screen.queryByTestId("timeline-copy-day")).not.toBeInTheDocument();
      expect(screen.queryAllByTestId("timeline-delete")).toHaveLength(0);
    });

    it("failed copy reports blocked clipboard access", async () => {
      copyTextMock.mockResolvedValueOnce(false);
      const user = userEvent.setup();
      await seedTwoExpenses();
      render(<DayTimeline />);

      await user.click(
        await waitFor(() => screen.getByTestId("timeline-copy-day"))
      );
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith(
          "Copy failed — clipboard access was blocked"
        )
      );
    });
  });
});
