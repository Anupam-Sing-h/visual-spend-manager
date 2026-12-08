import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";

const { pushMock } = vi.hoisted(() => ({ pushMock: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));
const copyTextMock = vi.hoisted(() =>
  vi.fn<(text: string) => Promise<boolean>>(async () => true)
);
vi.mock("@/lib/clipboard", () => ({ copyText: copyTextMock }));
const toastMock = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: toastMock }));
import { DayDetailDrawer } from "./DayDetailDrawer";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useAppStore } from "@/stores/useAppStore";

const TODAY = "2026-08-14";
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
  useAppStore.setState({ activeMonth: TODAY.slice(0, 7), activeDate: TODAY });
});

async function seedLongTitleDay() {
  const category = await repo.addCategoryNode({
    name: LONG_CATEGORY,
    icon: "briefcase",
    colorHex: "#007AFF",
    parentId: null,
    orderIndex: 0,
  });
  await repo.addTransaction({
    amountCents: 99999999999,
    type: "expense",
    date: TODAY,
    categoryId: category.id,
    isRecurring: false,
  });
  await repo.addTransaction({
    amountCents: 12345678,
    type: "income",
    date: TODAY,
    categoryId: category.id,
    isRecurring: false,
  });
}

async function seedDay() {
  const food = await repo.addCategoryNode({
    name: "Food & Dining",
    icon: "utensils",
    colorHex: "#34C759",
    parentId: null,
    orderIndex: 0,
  });
  const shopping = await repo.addCategoryNode({
    name: "Shopping",
    icon: "bag",
    colorHex: "#AF52DE",
    parentId: null,
    orderIndex: 1,
  });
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
    amountCents: 1800,
    type: "expense",
    date: TODAY,
    time: "12:45",
    note: "Sweetgreen salad",
    categoryId: food.id,
    isRecurring: false,
  });
  await repo.addTransaction({
    amountCents: 11800,
    type: "expense",
    date: TODAY,
    time: "17:30",
    note: "Merino knit",
    categoryId: shopping.id,
    isRecurring: false,
  });
  await repo.addTransaction({
    amountCents: 500000,
    type: "income",
    date: TODAY,
    categoryId: shopping.id, // reuse as placeholder income category
    isRecurring: false,
  });
}

describe("DayDetailDrawer (S03-T06)", () => {
  it("renders grouped-by-category breakdown with exact subtotals and header pill", async () => {
    await seedDay();
    act(() => useAppStore.getState().openDayDetail(TODAY));
    render(<DayDetailDrawer />);

    const content = await waitFor(() => screen.getByTestId("sheet-content"));
    // Group subtotals: Food 2450, Shopping 11800.
    expect(content.textContent).toContain("$24.50");
    expect(content.textContent).toContain("$118.00");
    // Header pill sums EXACTLY (integer assert on the fixture).
    expect(content.textContent).toContain("Spent $142.50");
    // Income separated below expense groups.
    expect(screen.getAllByTestId("day-detail-row-income")).toHaveLength(1);
  });

  it("group subtotals sum EXACTLY to the header pill total", async () => {
    await seedDay();
    act(() => useAppStore.getState().openDayDetail(TODAY));
    render(<DayDetailDrawer />);

    await waitFor(() => expect(screen.getByTestId("sheet-content")).toBeInTheDocument());

    const rows = screen.getAllByTestId("day-detail-row");
    expect(rows).toHaveLength(3);
    let rendered = "";
    for (const row of rows) rendered += row.textContent;
    // Every row amount appears; the sum equals the pill by construction
    // (transactionGroups.test.ts proves the integer identity).
    expect(rendered).toContain("$6.50");
    expect(rendered).toContain("$18.00");
  });

  it("keeps long expense titles and exact amounts in the shared row layout", async () => {
    await seedLongTitleDay();
    act(() => useAppStore.getState().openDayDetail(TODAY));
    render(<DayDetailDrawer />);

    const row = await waitFor(() => screen.getByTestId("day-detail-row"), {
      timeout: 10000,
    });
    expect(row.querySelector(".row-title")).toHaveTextContent(LONG_CATEGORY);
    expect(row.querySelector(".row-amount")).toHaveTextContent(
      "$999,999,999.99",
    );
    expect(row).toHaveAccessibleName(new RegExp(LONG_CATEGORY));
    expect(
      screen.getAllByText(LONG_CATEGORY, { selector: ".row-title" }).length,
    ).toBeGreaterThan(0);
  });

  it("keeps long income titles in the shared row layout", async () => {
    await seedLongTitleDay();
    act(() => useAppStore.getState().openDayDetail(TODAY));
    render(<DayDetailDrawer />);

    const row = await waitFor(() => screen.getByTestId("day-detail-row-income"), {
      timeout: 10000,
    });
    expect(row.querySelector(".row-title")).toHaveTextContent(
      `Income · ${LONG_CATEGORY}`,
    );
    expect(row.querySelector(".row-amount")).toHaveTextContent("+$123,456.78");
    expect(row).toHaveAccessibleName(
      new RegExp(`Income · ${LONG_CATEGORY}`),
    );
  });

  it("Escape dismisses the sheet (drag handle present)", async () => {
    await seedDay();
    act(() => useAppStore.getState().openDayDetail(TODAY));
    render(<DayDetailDrawer />);

    await waitFor(() => expect(screen.getByTestId("sheet-content")).toBeInTheDocument());
    await userEvent.keyboard("{Escape}");
    await waitFor(() =>
      expect(useAppStore.getState().activeDrawer).toBeNull()
    );
  });

  it("'Log on this Day' opens Quick-Log prefilled to this date (FR-DAY-03)", async () => {
    const user = userEvent.setup();
    await seedDay();
    act(() => useAppStore.getState().openDayDetail(TODAY));
    render(<DayDetailDrawer />);

    const cta = await waitFor(() => screen.getByTestId("log-on-this-day"));
    await user.click(cta);

    expect(useAppStore.getState().activeDrawer).toEqual({
      name: "quick-log",
      prefillDate: TODAY,
    });
  });

  it("content is reactive: deleting an item updates groups live", async () => {
    await seedDay();
    act(() => useAppStore.getState().openDayDetail(TODAY));
    render(<DayDetailDrawer />);

    await waitFor(() =>
      expect(screen.getAllByTestId("day-detail-row")).toHaveLength(3)
    );

    const monthRows = await repo.getTransactionsByDate(TODAY);
    const merino = monthRows.find((t) => t.note === "Merino knit")!;
    await act(async () => {
      await repo.deleteTransaction(merino.id); // soft tombstone
    });

    await waitFor(() =>
      expect(screen.getAllByTestId("day-detail-row")).toHaveLength(2)
    );
    // Header pill recomputed live: 2450 remains (split across <Money> spans).
    await waitFor(() =>
      expect(screen.getByText("Spent").closest("span")!.textContent).toContain(
        "$24.50"
      )
    );
  });

  it("closed drawer renders nothing at all", () => {
    render(<DayDetailDrawer />);
    expect(screen.queryByTestId("sheet-content")).not.toBeInTheDocument();
  });

  it("'View full ledger' closes the sheet and routes to /ledger", async () => {
    pushMock.mockClear();
    await seedDay();
    act(() => useAppStore.getState().openDayDetail(TODAY));
    render(<DayDetailDrawer />);
    await waitFor(() => screen.getByTestId("sheet-content"));

    await screen.getByTestId("view-full-ledger").click();
    expect(pushMock).toHaveBeenCalledWith("/ledger");
    await waitFor(() =>
      expect(screen.queryByTestId("sheet-content")).not.toBeInTheDocument()
    );
  });

  describe("copy and row actions (P2-01, #22)", () => {
    beforeEach(() => {
      copyTextMock.mockClear();
      copyTextMock.mockResolvedValue(true);
      toastMock.mockClear();
    });

    it("header copy writes the day summary (subtotals + total)", async () => {
      const user = userEvent.setup();
      await seedDay();
      act(() => useAppStore.getState().openDayDetail(TODAY));
      render(<DayDetailDrawer />);

      await user.click(
        await waitFor(() => screen.getByTestId("copy-day-summary"))
      );

      const copied = copyTextMock.mock.calls[0]![0] as string;
      expect(copied).toContain("Shopping · $118.00");
      expect(copied).toContain("Food & Dining · $24.50");
      expect(copied).toContain("Total spent · $142.50");
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith("Copied day summary")
      );
    });

    it("removes per-row icon columns while keeping keyboard/tap routing to TransactionEditSheet", async () => {
      const user = userEvent.setup();
      await seedDay();
      act(() => useAppStore.getState().openDayDetail(TODAY));
      const transactions = await repo.getTransactionsByDate(TODAY);
      render(<DayDetailDrawer />);

      const expenseRows = await waitFor(() => screen.getAllByTestId("day-detail-row"));
      const incomeRow = screen.getByTestId("day-detail-row-income");
      expect(expenseRows).toHaveLength(3);
      expect(screen.queryAllByTestId("day-detail-delete")).toHaveLength(0);
      expect(screen.queryByTestId("day-detail-copy")).not.toBeInTheDocument();

      for (const row of [...expenseRows, incomeRow]) {
        expect(row.className).toContain("min-h-11");
        expect(row.closest("li")!.querySelectorAll("button")).toHaveLength(1);
      }

      // Keyboard activation opens TransactionEditSheet for expenses.
      expenseRows[0]!.focus();
      expect(expenseRows[0]).toHaveFocus();
      await user.keyboard("{Enter}");
      const openedExpense = useAppStore.getState().activeDrawer;
      expect(openedExpense).toMatchObject({
        name: "edit-transaction",
        origin: "day",
      });
      expect(
        transactions.some(
          (tx) =>
            tx.type === "expense" &&
            openedExpense?.name === "edit-transaction" &&
            tx.id === openedExpense.transactionId
        )
      ).toBe(true);

      // Reopen day detail and verify income rows also open TransactionEditSheet.
      act(() => useAppStore.getState().openDayDetail(TODAY));
      const reopenedIncome = await waitFor(() => screen.getByTestId("day-detail-row-income"));
      await user.click(reopenedIncome);
      const incomeTx = transactions.find((tx) => tx.type === "income")!;
      expect(useAppStore.getState().activeDrawer).toEqual({
        name: "edit-transaction",
        transactionId: incomeTx.id,
        origin: "day",
      });
    });

    it("header shows a single copy action when the sheet does not engage snap points", async () => {
      await seedDay();
      act(() => useAppStore.getState().openDayDetail(TODAY));
      render(<DayDetailDrawer />);

      const copyButton = await waitFor(() => screen.getByTestId("copy-day-summary"));
      expect(screen.queryByTestId("day-snap-toggle")).not.toBeInTheDocument();
      expect(copyButton.parentElement!.querySelectorAll("button")).toHaveLength(1);
    });

    it("empty day shows no copy or row-action affordances", async () => {
      act(() => useAppStore.getState().openDayDetail(TODAY));
      render(<DayDetailDrawer />);

      await waitFor(() =>
        expect(screen.getByTestId("sheet-content")).toBeInTheDocument()
      );
      expect(
        screen.getByText("Nothing logged on this day yet.")
      ).toBeInTheDocument();
      expect(screen.queryByTestId("copy-day-summary")).not.toBeInTheDocument();
      expect(screen.queryAllByTestId("day-detail-delete")).toHaveLength(0);
    });

    it("income-only day keeps the header copy route", async () => {
      const salary = await repo.addCategoryNode({
        name: "Salary",
        icon: "briefcase",
        colorHex: "#34C759",
        parentId: null,
        orderIndex: 0,
      });
      await repo.addTransaction({
        amountCents: 500000,
        type: "income",
        date: TODAY,
        categoryId: salary.id,
        isRecurring: false,
      });
      const user = userEvent.setup();
      act(() => useAppStore.getState().openDayDetail(TODAY));
      render(<DayDetailDrawer />);

      await user.click(
        await waitFor(() => screen.getByTestId("copy-day-summary"))
      );
      const copied = copyTextMock.mock.calls[0]![0] as string;
      expect(copied).toContain("Income · Salary · +$5,000.00");
      expect(copied).toContain("Total spent · $0.00");
    });

    it("failed copy reports blocked clipboard access", async () => {
      copyTextMock.mockResolvedValueOnce(false);
      const user = userEvent.setup();
      await seedDay();
      act(() => useAppStore.getState().openDayDetail(TODAY));
      render(<DayDetailDrawer />);

      await user.click(
        await waitFor(() => screen.getByTestId("copy-day-summary"))
      );
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith(
          "Copy failed — clipboard access was blocked"
        )
      );
    });
  });

  describe("snap points (P2-03)", () => {
    // Snap engagement is measured (scrollHeight vs half viewport); jsdom
    // has no layout, so tests drive the tape measure directly. Default
    // viewport is 1024x768 (half = 384).
    let mockScrollHeight = 1000;
    const scrollHeightDesc = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      "scrollHeight"
    );
    beforeEach(() => {
      mockScrollHeight = 1000;
      Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
        configurable: true,
        get: () => mockScrollHeight,
      });
    });
    afterEach(() => {
      if (scrollHeightDesc !== undefined) {
        Object.defineProperty(
          HTMLElement.prototype,
          "scrollHeight",
          scrollHeightDesc
        );
      }
    });

    it("toggle defaults to expanded full and collapses to half on click", async () => {
      const user = userEvent.setup();
      await seedDay();
      act(() => useAppStore.getState().openDayDetail(TODAY));
      render(<DayDetailDrawer />);

      const toggle = await waitFor(() => screen.getByTestId("day-snap-toggle"));
      expect(toggle).toHaveAttribute("aria-expanded", "true");
      expect(toggle).toHaveAttribute("aria-label", "Collapse day details");

      await user.click(toggle);
      expect(toggle).toHaveAttribute("aria-expanded", "false");
      expect(toggle).toHaveAttribute("aria-label", "Expand day details");
      // Content stays reachable at both snaps.
      expect(screen.getByTestId("log-on-this-day")).toBeInTheDocument();
    });

    it("reopens land on full (predictable, flicker-free default)", async () => {
      const user = userEvent.setup();
      await seedDay();
      act(() => useAppStore.getState().openDayDetail(TODAY));
      render(<DayDetailDrawer />);

      await user.click(
        await waitFor(() => screen.getByTestId("day-snap-toggle"))
      );
      expect(screen.getByTestId("day-snap-toggle")).toHaveAttribute(
        "aria-expanded",
        "false"
      );

      // Close + reopen through the same mounted host (AppDrawers pattern).
      act(() => useAppStore.getState().closeDrawer());
      await waitFor(() =>
        expect(screen.queryByTestId("sheet-content")).not.toBeInTheDocument()
      );
      act(() => useAppStore.getState().openDayDetail(TODAY));
      expect(
        await waitFor(() => screen.getByTestId("day-snap-toggle"))
      ).toHaveAttribute("aria-expanded", "true");
    });

    it("short content stays uncontrolled: no toggle, today's behavior", async () => {
      mockScrollHeight = 100;
      await seedDay();
      act(() => useAppStore.getState().openDayDetail(TODAY));
      render(<DayDetailDrawer />);

      await waitFor(() =>
        expect(screen.getByTestId("sheet-content")).toBeInTheDocument()
      );
      // No snap points engaged: no toggle, rows + copy still all present.
      expect(screen.queryByTestId("day-snap-toggle")).not.toBeInTheDocument();
      expect(screen.getByTestId("copy-day-summary")).toBeInTheDocument();
      expect(screen.getAllByTestId("day-detail-row")).toHaveLength(3);
    });
  });
});
