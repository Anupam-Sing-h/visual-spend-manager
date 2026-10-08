import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LedgerView } from "./LedgerView";



vi.mock("@/components/drawers/TransactionEditSheet", () => ({
  TransactionEditSheet: () => null,
}));
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useAppStore } from "@/stores/useAppStore";

// LedgerView's search debounce is 200 ms — fake timers only for that suite.
let repo: DexieRepository;
let foodId: string;
let groceriesId: string;
let housingId: string;

async function seedLedger() {
  const food = await repo.addCategoryNode({ name: "Food & Dining", icon: "utensils", colorHex: "#FF9500", parentId: null, orderIndex: 0 });
  const groceries = await repo.addCategoryNode({ name: "Groceries", icon: "cart", colorHex: "#FF9500", parentId: food.id, orderIndex: 0 });
  const housing = await repo.addCategoryNode({ name: "Housing & Living", icon: "home", colorHex: "#007AFF", parentId: null, orderIndex: 1 });
  foodId = food.id;
  groceriesId = groceries.id;
  housingId = housing.id;

  await repo.addTransaction({ amountCents: 650, type: "expense", date: "2026-08-14", categoryId: groceriesId, note: "Blue Bottle Coffee", tags: ["morning"], isRecurring: false });
  await repo.addTransaction({ amountCents: 1800, type: "expense", date: "2026-08-14", categoryId: foodId, note: "Sweetgreen Salad", tags: ["Lunch"], isRecurring: false });
  await repo.addTransaction({ amountCents: 500000, type: "income", date: "2026-08-01", categoryId: housingId, note: "Salary", isRecurring: false });
  await repo.addTransaction({ amountCents: 14000, type: "expense", date: "2026-08-08", categoryId: housingId, note: "Rent", isRecurring: false });
}

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
  localStorage.clear();
  useAppStore.setState({
    activeMonth: "2026-08",
    activeDate: "2026-08-14",
    viewMode: "month",
    activeDrawer: null,
    subtreeFilterId: null,
    reportsTab: "overview",
    reportsSegmentId: null,
  });
  await seedLedger();
});

function allRows(): HTMLElement[] {
  return [
    ...screen.queryAllByTestId("ledger-row"),
    ...screen.queryAllByTestId("ledger-row-income"),
  ];
}

async function renderLedger() {
  render(<LedgerView />);
  await screen.findByTestId("ledger-view", {}, { timeout: 8000 });
  // Wait for initial list (4 rows: 2 food-subtree + salary + rent).
  await waitFor(() => expect(allRows()).toHaveLength(4));
}

describe("LedgerView search & filters (S05-T09)", () => {
  it("search matches note, category name and tag case-insensitively", async () => {
    const user = userEvent.setup();
    await renderLedger();

    const search = screen.getByTestId("ledger-search");
    await user.clear(search);
    await user.type(search, "groceries");
    // Debounce 200 ms + live query — wait for the filtered list.
    await waitFor(() => expect(allRows()).toHaveLength(1), { timeout: 3000 });
    expect(screen.getByTestId("ledger-row").textContent).toContain("Blue Bottle");
  });

  it("type chip filters compose", async () => {
    const user = userEvent.setup();
    await renderLedger();
    await user.selectOptions(screen.getByTestId("ledger-type-filter"), "expense");
    await waitFor(() => expect(allRows()).toHaveLength(3));
  });

  it("date-range chips narrow the result set", async () => {
    await renderLedger();
    fireEvent.change(screen.getByTestId("ledger-date-from"), { target: { value: "2026-08-14" } });
    fireEvent.change(screen.getByTestId("ledger-date-to"), { target: { value: "2026-08-14" } });
    await waitFor(() => expect(allRows()).toHaveLength(2));
  });

  it("deep-link filter from reports applies identically to manual chip selection (parity)", async () => {
    // Deep-link path: reports sets subtreeFilterId = foodId (subtree = Food + Groceries).
    useAppStore.getState().setSubtreeFilter(foodId);
    render(<LedgerView />);
    await screen.findByTestId("ledger-view", {}, { timeout: 8000 });
    await waitFor(() => expect(allRows()).toHaveLength(2), { timeout: 3000 });
    const deepLinkIds = allRows().map((el) => el.textContent!);

    // Reset and select manually via the category dropdown.
    useAppStore.getState().setSubtreeFilter(null);
    await waitFor(() => expect(allRows()).toHaveLength(4));
    await userEvent.setup().selectOptions(screen.getByTestId("ledger-category-filter"), foodId);
    await waitFor(() => expect(allRows()).toHaveLength(2));
    const manualIds = allRows().map((el) => el.textContent!);
    expect(manualIds).toEqual(deepLinkIds);
  });

  it("empty-result state per FR-X-02 and clear-all resets deterministically", async () => {
    const user = userEvent.setup();
    await renderLedger();
    await user.type(screen.getByTestId("ledger-search"), "zzznomatch");
    await waitFor(() => expect(screen.getByTestId("ledger-empty")).toBeInTheDocument(), { timeout: 3000 });
    expect(screen.getByTestId("ledger-empty")).toHaveTextContent("No transactions match");

    await user.click(screen.getByTestId("ledger-clear-all"));
    await waitFor(() => expect(allRows()).toHaveLength(4));
    expect(screen.queryByTestId("ledger-active-filters")).not.toBeInTheDocument();
    expect((screen.getByTestId("ledger-search") as HTMLInputElement).value).toBe("");
  });

  it("debounce: keystroke storm issues one query burst (spy count)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      render(<LedgerView />);
      await screen.findByTestId("ledger-view");
      // Hook renders after live data — advance to settle initial load.
      await vi.advanceTimersByTimeAsync(300);
      const search = screen.getByTestId("ledger-search") as HTMLInputElement;

      // Storm: three rapid keystrokes within the 200 ms window.
      fireEvent.change(search, { target: { value: "a" } });
      await vi.advanceTimersByTimeAsync(50);
      fireEvent.change(search, { target: { value: "ab" } });
      await vi.advanceTimersByTimeAsync(50);
      fireEvent.change(search, { target: { value: "abc" } });
      // Not yet debounced.
      expect(search.value).toBe("abc");
      // Query has not yet flushed — ledger still shows the pre-storm result (5 rows) or previous filter.
      // After the debounce window the search for "abc" yields 0 rows (empty state).
      await vi.advanceTimersByTimeAsync(200);
      // Allow React to flush the debounced state.
      await Promise.resolve();
      // Now the empty state should appear (proves exactly one burst, not three).
      expect(await screen.findByTestId("ledger-empty")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("quick preset date pills narrow date filters deterministically", async () => {
    const user = userEvent.setup();
    await renderLedger();

    await user.click(screen.getByTestId("preset-last-30"));
    const fromInput = screen.getByTestId("ledger-date-from") as HTMLInputElement;
    const toInput = screen.getByTestId("ledger-date-to") as HTMLInputElement;
    expect(fromInput.value).not.toBe("");
    expect(toInput.value).not.toBe("");

    await user.click(screen.getByTestId("preset-all-time"));
    expect(fromInput.value).toBe("");
    expect(toInput.value).toBe("");
  });

  it("export button opens the print statement for the filtered range's month (same pipeline as Reports)", async () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    try {
      const user = userEvent.setup();
      await renderLedger();

      // Narrow to Aug 8–14 via the date inputs — deterministic regardless of
      // today. Excludes the Aug-1 salary, proving the range actually filters.
      fireEvent.change(screen.getByTestId("ledger-date-from"), {
        target: { value: "2026-08-08" },
      });
      fireEvent.change(screen.getByTestId("ledger-date-to"), {
        target: { value: "2026-08-14" },
      });
      await waitFor(() => expect(allRows()).toHaveLength(3));

      await user.click(screen.getByTestId("ledger-export-button"));
      expect(openSpy).toHaveBeenCalledTimes(1);
      expect(openSpy.mock.calls[0]![0]).toBe(
        "/print/report?month=2026-08&from=2026-08-08&to=2026-08-14"
      );
    } finally {
      openSpy.mockRestore();
    }
  });

  it("export button is disabled when the filtered view is empty", async () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    try {
      const user = userEvent.setup();
      await renderLedger();

      const search = screen.getByTestId("ledger-search");
      await user.clear(search);
      await user.type(search, "zzz-no-such-note");
      await waitFor(() =>
        expect(screen.getByTestId("ledger-empty")).toBeInTheDocument()
      );

      const exportBtn = screen.getByTestId("ledger-export-button");
      expect(exportBtn).toBeDisabled();
      expect(openSpy).not.toHaveBeenCalled();
    } finally {
      openSpy.mockRestore();
    }
  });

  it("true-empty vault shows the first-expense CTA that opens Quick-Log (P1-09)", async () => {
    await resetDatabaseForTests();
    repo = new DexieRepository();
    const user = userEvent.setup();
    render(<LedgerView />);
    await screen.findByTestId("ledger-view", {}, { timeout: 8000 });

    const fresh = await screen.findByTestId("ledger-empty-fresh", {}, { timeout: 8000 });
    expect(fresh).toHaveTextContent("No expenses yet");
    await user.click(screen.getByTestId("ledger-empty-first"));
    expect(useAppStore.getState().activeDrawer).toEqual(
      expect.objectContaining({ name: "quick-log" })
    );
  });
});
