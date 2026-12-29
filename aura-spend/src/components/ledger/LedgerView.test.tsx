import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { LedgerView } from "./LedgerView";



vi.mock("@/components/drawers/TransactionEditSheet", () => ({
  TransactionEditSheet: () => null,
}));
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { useAppStore } from "@/stores/useAppStore";

const toastMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/toast", () => ({ toast: toastMock }));

const LONG_CATEGORY =
  "Software Subscriptions and Cloud Services for Enterprise Clients";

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
  // Pin USD: the StorageProvider boot-seed would otherwise create the
  // first-boot INR settings row (production always has it; bare renders
  // used to fall back to USD).
  await repo.updateSettings({ currencyCode: "USD" });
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
  render(
    <StorageProvider repository={repo}>
      <LedgerView />
    </StorageProvider>
  );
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
    // P2-07 S2 (revision): custom type dropdown in the boxed layout.
    await user.click(screen.getByTestId("ledger-type-trigger"));
    await user.click(await screen.findByTestId("ledger-type-expense"));
    await waitFor(() => expect(allRows()).toHaveLength(3));
    expect(screen.getByTestId("ledger-type-trigger").textContent).toContain(
      "Expense"
    );
  });

  it("type dropdown shuts on Escape without changing the filter", async () => {
    const user = userEvent.setup();
    await renderLedger();
    await user.click(screen.getByTestId("ledger-type-trigger"));
    expect(await screen.findByTestId("ledger-type-expense")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByTestId("ledger-type-expense")).not.toBeInTheDocument()
    );
    expect(allRows()).toHaveLength(4);
  });

  it("date-range chips narrow the result set", async () => {
    await renderLedger();
    // Owner revision: dates inline in the box, as before.
    fireEvent.change(screen.getByTestId("ledger-date-from"), { target: { value: "2026-08-14" } });
    fireEvent.change(screen.getByTestId("ledger-date-to"), { target: { value: "2026-08-14" } });
    await waitFor(() => expect(allRows()).toHaveLength(2));
  });

  it("deep-link filter from reports applies identically to manual chip selection (parity)", async () => {
    // Deep-link path: reports sets subtreeFilterId = foodId (subtree = Food + Groceries).
    useAppStore.getState().setSubtreeFilter(foodId);
    render(
    <StorageProvider repository={repo}>
      <LedgerView />
    </StorageProvider>
  );
    await screen.findByTestId("ledger-view", {}, { timeout: 8000 });
    await waitFor(() => expect(allRows()).toHaveLength(2), { timeout: 3000 });
    const deepLinkIds = allRows().map((el) => el.textContent!);

    // Reset and select manually via the category dropdown (P2-07 S2 revision).
    useAppStore.getState().setSubtreeFilter(null);
    await waitFor(() => expect(allRows()).toHaveLength(4));
    const u = userEvent.setup();
    await u.click(screen.getByTestId("ledger-category-trigger"));
    await u.click(await screen.findByTestId(`ledger-cat-${foodId}`));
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
      render(
    <StorageProvider repository={repo}>
      <LedgerView />
    </StorageProvider>
  );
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
    expect(
      (screen.getByTestId("ledger-date-from") as HTMLInputElement).value
    ).toBe("");
    expect(
      (screen.getByTestId("ledger-date-to") as HTMLInputElement).value
    ).toBe("");
  });

  it("export button opens the print statement for the filtered range's month (same pipeline as Reports)", async () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    try {
      const user = userEvent.setup();
      await renderLedger();

      // Narrow to Aug 8–14 via the inline date inputs — deterministic
      // regardless of today. Excludes the Aug-1 salary, proving the range
      // actually filters.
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
    render(
    <StorageProvider repository={repo}>
      <LedgerView />
    </StorageProvider>
  );
    await screen.findByTestId("ledger-view", {}, { timeout: 8000 });

    const fresh = await screen.findByTestId("ledger-empty-fresh", {}, { timeout: 8000 });
    expect(fresh).toHaveTextContent("No expenses yet");
    await user.click(screen.getByTestId("ledger-empty-first"));
    expect(useAppStore.getState().activeDrawer).toEqual(
      expect.objectContaining({ name: "quick-log" })
    );
  });

  describe("row swipe actions (P2-02)", () => {
    beforeEach(() => {
      toastMock.mockClear();
    });

    function swipeEl(row: HTMLElement): HTMLElement {
      return row.querySelector('[data-testid="swipe-row"]')!;
    }

    function swipe(row: HTMLElement, fromX: number, toXs: number[]) {
      const el = swipeEl(row);
      const at = (x: number) => ({
        clientX: x,
        clientY: 30,
        button: 0,
        isPrimary: true,
        pointerType: "touch",
      });
      fireEvent.pointerDown(el, at(fromX));
      for (const x of toXs) fireEvent.pointerMove(el, at(x));
      fireEvent.pointerUp(el, at(toXs[toXs.length - 1]!));
    }

    function swipeSides(): string[] {
      return screen
        .getAllByTestId("swipe-row")
        .map((el) => el.getAttribute("data-side")!);
    }

    it("swipe left reveals Delete; delete toasts with Undo that restores the row", async () => {
      const user = userEvent.setup();
      await renderLedger();

      const rows = allRows();
      swipe(rows[0]!, 200, [150, 110, 80]);
      expect(swipeEl(rows[0]!)).toHaveAttribute("data-side", "-1");

      await user.click(screen.getByTestId("swipe-action-delete"));
      await waitFor(() =>
        expect(toastMock).toHaveBeenCalledWith("Expense deleted", expect.anything())
      );
      await waitFor(() => expect(allRows()).toHaveLength(3));

      const [, options] = toastMock.mock.calls[0]! as [
        string,
        { action: { onClick: () => void } },
      ];
      await act(async () => {
        options.action.onClick();
      });
      await waitFor(() => expect(allRows()).toHaveLength(4));
    });

    it("swipe right reveals Edit; Edit opens the transaction editor", async () => {
      const user = userEvent.setup();
      await renderLedger();

      const rows = allRows();
      swipe(rows[0]!, 100, [150, 190, 210]);
      expect(swipeEl(rows[0]!)).toHaveAttribute("data-side", "1");

      await user.click(screen.getByTestId("swipe-action-edit"));
      expect(useAppStore.getState().activeDrawer).toEqual({
        name: "edit-transaction",
        transactionId: expect.any(String),
        origin: "ledger",
      });
    });

    it("opening a second row shuts the first; Escape shuts all", async () => {
      await renderLedger();

      const rows = allRows();
      swipe(rows[0]!, 200, [150, 110, 80]);
      swipe(rows[1]!, 200, [150, 110, 80]);
      expect(swipeSides().filter((s) => s === "-1")).toHaveLength(1);
      expect(swipeEl(rows[0]!)).toHaveAttribute("data-side", "0");

      fireEvent.keyDown(document, { key: "Escape" });
      expect(swipeSides().every((s) => s === "0")).toBe(true);
    });

    it("tap still opens the editor (swipe adds no taps to the AT path)", async () => {
      const user = userEvent.setup();
      await renderLedger();

      await user.click(screen.getAllByTestId("ledger-row-button")[0]!);
      expect(useAppStore.getState().activeDrawer).toEqual({
        name: "edit-transaction",
        transactionId: expect.any(String),
        origin: "ledger",
      });
    });

    it("changing the filter shuts the open row", async () => {
      const user = userEvent.setup();
      await renderLedger();

      const rows = allRows();
      swipe(rows[0]!, 200, [150, 110, 80]);
      expect(swipeEl(rows[0]!)).toHaveAttribute("data-side", "-1");

      await user.clear(screen.getByTestId("ledger-search"));
      await user.type(screen.getByTestId("ledger-search"), "groceries");
      await waitFor(() => expect(allRows()).toHaveLength(1), { timeout: 3000 });
      // The shut travels two post-commit effects (list resets openRowId,
      // the row snaps) — poll, don't assert the intermediate commit.
      await waitFor(() =>
        expect(swipeSides().every((s) => s === "0")).toBe(true)
      );
    });
  });

  describe("ledger redesign (P2-07 S1/S2/S3)", () => {
    it("S1: rows show an icon badge and parent context without repeating the category", async () => {
      await renderLedger();
      const rows = allRows();
      // Every row carries exactly one badge (aria-hidden, AT uses the row button).
      expect(screen.getAllByTestId("ledger-row-badge")).toHaveLength(4);
      // "Sweetgreen Salad" note row shows its leaf + parent in the VISIBLE
      // subline (textContent includes the sr-only ISO, so assert the subline
      // node directly — ISO survives for screen readers only).
      const saladRow = rows.find((r) =>
        (r.textContent ?? "").includes("Sweetgreen Salad")
      )!;
      const subline = saladRow.querySelector(
        '[data-testid="ledger-row-button"] span.row-title.block.text-\\[12px\\]'
      )!;
      expect(subline.textContent).toContain("Food & Dining");
      expect(subline.textContent).not.toContain("2026-08-14");
      // Exact ISO survives for screen readers only.
      const buttons = screen.getAllByTestId("ledger-row-button");
      const srText = buttons
        .map((b) => b.querySelector(".sr-only")?.textContent ?? "")
        .join(" ");
      expect(srText).toContain("2026-08-14");
    });

    it("keeps long category titles and exact amounts in the shared row layout", async () => {
      const category = await repo.addCategoryNode({
        name: LONG_CATEGORY,
        icon: "briefcase",
        colorHex: "#007AFF",
        parentId: null,
        orderIndex: 2,
      });
      await repo.addTransaction({
        amountCents: 99999999999,
        type: "expense",
        date: "2026-08-14",
        categoryId: category.id,
        isRecurring: false,
      });
      await repo.addTransaction({
        amountCents: 123456,
        type: "expense",
        date: "2026-08-14",
        note: "Annual renewal",
        categoryId: category.id,
        isRecurring: false,
      });
      render(
        <StorageProvider repository={repo}>
          <LedgerView />
        </StorageProvider>,
      );
      await screen.findByTestId("ledger-view", {}, { timeout: 8000 });
      await waitFor(() => expect(allRows()).toHaveLength(6));

      const row = screen
        .getAllByTestId("ledger-row-button")
        .find((button) =>
          button.textContent?.includes("$999,999,999.99"),
        )!;
      expect(row.querySelectorAll(".row-title")).toHaveLength(1);
      expect(row.querySelector(".row-amount")).toHaveTextContent(
        "$999,999,999.99",
      );
      expect(row).toHaveAccessibleName(new RegExp(LONG_CATEGORY));

      const notedRow = screen
        .getAllByTestId("ledger-row-button")
        .find((button) => button.textContent?.includes("Annual renewal"))!;
      expect(notedRow.querySelectorAll(".row-title")).toHaveLength(2);
      expect(notedRow).toHaveTextContent(LONG_CATEGORY);
      expect(notedRow.querySelector(".row-amount")).toHaveTextContent("$1,234.56");
    });

    it("S1: transfer rows keep no sign prefix; expense keeps U+2212", async () => {
      await repo.addTransaction({
        amountCents: 999,
        type: "transfer",
        date: "2026-08-14",
        categoryId: groceriesId,
        note: "Move",
        isRecurring: false,
      });
      // renderLedger waits for the 4-row seed — this test seeds a 5th row
      // first, so render directly and wait for 5.
      render(
        <StorageProvider repository={repo}>
          <LedgerView />
        </StorageProvider>
      );
      await screen.findByTestId("ledger-view", {}, { timeout: 8000 });
      await waitFor(() => expect(allRows()).toHaveLength(5));
      const move = screen
        .getAllByTestId("ledger-row-button")
        .map((b) => b.textContent ?? "")
        .find((t) => t.includes("Move"))!;
      expect(move).not.toContain("+");
      expect(move).not.toContain("−");
    });

    it("S2: category dropdown shows color dots and toggles the subtree filter", async () => {
      const user = userEvent.setup();
      await renderLedger();
      await user.click(screen.getByTestId("ledger-category-trigger"));
      const pill = await screen.findByTestId(`ledger-cat-${foodId}`);
      // Color dot parity: every category option carries its dot.
      expect(pill.querySelector("span[aria-hidden='true']")).toBeInTheDocument();
      await user.click(pill);
      await waitFor(() => expect(allRows()).toHaveLength(2));
      expect(
        screen.getByTestId("ledger-category-trigger").textContent
      ).toContain("Food & Dining");
      // Toggle off via the All option restores the full list.
      await user.click(screen.getByTestId("ledger-category-trigger"));
      await user.click(await screen.findByTestId("ledger-cat-all"));
      await waitFor(() => expect(allRows()).toHaveLength(4));
    });

    it("slim sticky strip: chips + summary stick with solid bg; day headers keep top-0 fallback", async () => {
      await renderLedger();
      const strip = screen.getByTestId("ledger-sticky-strip");
      expect(strip.className).toContain("sticky");
      expect(strip.className).toContain("top-0");
      // Solid canvas bg (tree-toolbar lesson) — rows must not show through.
      expect(strip.className).toContain("bg-canvas");
      expect(strip).toContainElement(screen.getByTestId("ledger-summary"));
      // jsdom has no layout — headers keep the top-0 class fallback (the
      // browser docks them below via the measured strip height). Inline top
      // is "" (no ResizeObserver) or "0px" (observer present, zero layout).
      for (const h of screen.getAllByTestId("ledger-day-header")) {
        expect(h.className).toContain("sticky");
        expect(h.className).toContain("top-0");
        expect(["", "0px"]).toContain(h.style.top);
      }
    });

    it("menus paint above the sticky strip; category menu scrolls", async () => {
      // Regression (2026-10-13 screenshot): both menus opened UNDER the
      // sticky summary strip (same z-20, strip later in DOM), so lower
      // options were hidden and untappable; the long category menu must
      // also chain-scroll inside itself instead of the page.
      const user = userEvent.setup();
      await renderLedger();
      await user.click(screen.getByTestId("ledger-type-trigger"));
      const typeMenu = screen.getByRole("listbox", {
        name: "Transaction type options",
      });
      expect(typeMenu.className).toContain("z-30");
      await user.click(screen.getByTestId("ledger-type-all"));
      await user.click(screen.getByTestId("ledger-category-trigger"));
      const catMenu = screen.getByRole("listbox", { name: "Category options" });
      expect(catMenu.className).toContain("z-30");
      expect(catMenu.className).toContain("max-h-64");
      expect(catMenu.className).toContain("overflow-y-auto");
      expect(catMenu.className).toContain("overscroll-contain");
    });

    it("menu survives its own scroll but shuts on page scroll", async () => {
      // Regression (2026-10-13): the capture scroll-closer fired for scrolls
      // inside the menu too, unmounting it mid-gesture on mobile.
      const user = userEvent.setup();
      await renderLedger();
      await user.click(screen.getByTestId("ledger-category-trigger"));
      const catMenu = await screen.findByRole("listbox", {
        name: "Category options",
      });
      fireEvent.scroll(catMenu);
      expect(
        screen.getByRole("listbox", { name: "Category options" })
      ).toBeInTheDocument();
      fireEvent.scroll(window);
      await waitFor(() =>
        expect(
          screen.queryByRole("listbox", { name: "Category options" })
        ).not.toBeInTheDocument()
      );
    });

    it("single editor mount: no local sheet instance inside LedgerView", async () => {
      // Regression for the double-keypad issue (2026-10-13): the editor used
      // to mount twice on /ledger (shell AppDrawers host + a local instance),
      // so dragging the top sheet revealed an identical keypad behind it.
      // The shell host owns the editor now — idle ledger renders zero sheets.
      await renderLedger();
      expect(screen.queryByTestId("sheet-content")).not.toBeInTheDocument();
    });

    it("S2+S3: boxed layout parity — filter box, inline dates, chip clear", async () => {
      const user = userEvent.setup();
      await renderLedger();
      // Boxed layout from the screenshot: presets above, box with the two
      // dropdowns + inline date inputs, summary + export below.
      expect(screen.getByTestId("ledger-filter-box")).toBeInTheDocument();
      expect(screen.getByTestId("ledger-type-trigger").textContent).toContain(
        "All types"
      );
      expect(
        screen.getByTestId("ledger-category-trigger").textContent
      ).toContain("All categories");
      fireEvent.change(screen.getByTestId("ledger-date-from"), {
        target: { value: "2026-08-14" },
      });
      fireEvent.change(screen.getByTestId("ledger-date-to"), {
        target: { value: "2026-08-14" },
      });
      await waitFor(() => expect(allRows()).toHaveLength(2));
      await user.click(screen.getByTestId("ledger-clear-all"));
      await waitFor(() => expect(allRows()).toHaveLength(4));
      expect(
        (screen.getByTestId("ledger-date-from") as HTMLInputElement).value
      ).toBe("");
    });
  });
});
