import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { QuickLogDrawer } from "./QuickLogDrawer";
import { SmartLeafChips } from "./SmartLeafChips";
import { resetDatabaseForTests, getDatabase } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useAppStore } from "@/stores/useAppStore";
import { computeLeafShortcuts } from "@/utils/leafShortcuts";
import { StorageProvider } from "@/components/providers/StorageProvider";

// P0-03 save notice: capture calls without rendering the NoticeHost.
const toastMock = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn() }));
vi.mock("@/lib/toast", () => ({ toast: toastMock }));

const TODAY = "2026-08-14";

let repo: DexieRepository;

// Quick-Log opens on the real 'today' (P0-03), so pin the clock to the
// fixture day. Only Date is faked; userEvent/waitFor timers stay real.
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

beforeEach(async () => {
  vi.restoreAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
  await resetDatabaseForTests();
  repo = new DexieRepository();
  toastMock.mockClear();
  toastMock.error.mockClear();
  await repo.updateSettings({ currencyConfirmedAt: "2026-08-01T00:00:00.000Z" });
  useAppStore.setState({
    activeMonth: TODAY.slice(0, 7),
    activeDate: TODAY,
    activeDrawer: null,
  });
});

async function seedTaxonomyWithUsage() {
  const coffee = await repo.addCategoryNode({
    name: "Cafes & Coffee",
    icon: "coffee",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 0,
  });
  const groceries = await repo.addCategoryNode({
    name: "Groceries",
    icon: "cart",
    colorHex: "#34C759",
    parentId: null,
    orderIndex: 1,
  });
  const transit = await repo.addCategoryNode({
    name: "Transit",
    icon: "bus",
    colorHex: "#007AFF",
    parentId: null,
    orderIndex: 2,
  });

  // History STRICTLY BEFORE today (index+1): today stays clean so save
  // assertions can't collide with seeded fixtures.
  const daysAgo = (n: number) => {
    const d = new Date(`${TODAY}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
  };
  for (const [category, count] of [
    [coffee, 5],
    [groceries, 2],
  ] as const) {
    for (let index = 0; index < count; index++) {
      await repo.addTransaction({
        amountCents: 450,
        type: "expense",
        date: daysAgo(index + 1),
        time: "08:00",
        categoryId: category.id,
        isRecurring: false,
      });
    }
  }
  return { coffee, groceries, transit };
}

function openQuickLog(prefillDate?: string) {
  act(() => useAppStore.getState().openQuickLog(prefillDate));
}

function renderDrawer() {
  return render(
    <StorageProvider repository={repo}>
      <QuickLogDrawer />
    </StorageProvider>
  );
}

describe("QuickLogDrawer — the 2-Tap core path (S03-T08)", () => {
  it("E2E flow: open FAB → type 450 → tap 'Cafes' chip ⇒ row persisted with correct cents/category/date", async () => {
    const { coffee } = await seedTaxonomyWithUsage();
    const user = userEvent.setup();

    // The FAB path: store action the FAB fires.
    openQuickLog();
    renderDrawer();

    await waitFor(() => expect(screen.getByTestId("numpad")).toBeInTheDocument());

    await user.click(screen.getByTestId("key-4"));
    await user.click(screen.getByTestId("key-5"));
    await user.click(screen.getByTestId("key-0"));

    // TAP #2 — one chip completes the save. The optimistic-paint clock
    // starts HERE: the budget covers the save pipeline post-tap.
    const startedAt = Date.now();
    await user.click(
      screen.getAllByTestId("leaf-chip").find((chip) =>
        chip.getAttribute("data-category-id") === coffee.id
      )!
    );

    // Optimistic paint: drawer closes synchronously with the click.
    await waitFor(() =>
      expect(useAppStore.getState().activeDrawer).toBeNull()
    );
    const paintedAt = Date.now();

    // Row persisted with exact integer cents + linkage. Today held ZERO
    // coffee rows before (seeds live strictly in the past), so this row is
    // unambiguously the one the 2-tap flow wrote.
    const rows = await repo.getTransactionsByDate(TODAY);
    const saved = rows.find((t) => t.categoryId === coffee.id);
    expect(saved).toBeDefined();
    expect(saved!.amountCents).toBe(45000); // "450" → 45000¢ exactly
    expect(saved!.type).toBe("expense");
    expect(saved!.date).toBe(TODAY);
    expect(saved!.time).toMatch(/^\d{2}:\d{2}$/);
    // Optimistic budget: close+commit under 400 ms post-tap.
    expect(paintedAt - startedAt).toBeLessThan(400);
  }, 30000);

  it("chips re-rank after save — just-used item surfaces to the top", async () => {
    const { transit, groceries } = await seedTaxonomyWithUsage();
  openQuickLog();
    renderDrawer();

    // Cold 'Transit' has no history; chips initially exclude it (6 slots,
    // only 3 categories here → all appear). Assert initial order puts
    // coffee first by score, then log into Transit twice and watch it rise.
    const orderNow = () =>
      screen
        .getAllByTestId("leaf-chip")
        .map((chip) => chip.getAttribute("data-category-id"));

    await waitFor(() => expect(screen.getAllByTestId("leaf-chip").length).toBeGreaterThan(0));
    const before = orderNow();
    expect(before[0]).toBeDefined();

    // Save two logs through the fast path into transit.
    await act(async () => {
      for (let i = 0; i < 2; i++) {
        await repo.addTransaction({
          amountCents: 275,
          type: "expense",
          date: TODAY,
          time: `09:1${i}`,
          categoryId: transit.id,
          isRecurring: false,
        });
      }
    });

    // Live scorer recompute: transit now outranks groceries (never-used
    // decay) — observable without remounting anything.
    await waitFor(() => {
      const after = orderNow();
      expect(after.indexOf(transit.id)).toBeLessThan(after.indexOf(groceries.id));
    });
  }, 30000);

  it("empty-history cold start shows sensible defaults (order-index leaves)", async () => {
    // No transactions at all: every leaf scores 0 → tie-break by orderIndex.
    const leaves = await repo.getLeafCategoryShortcuts(6);
    const a = await repo.addCategoryNode({ name: "Alpha", icon: "tag", colorHex: "#111111", parentId: null, orderIndex: 0 });
    void leaves;
    const b = await repo.addCategoryNode({ name: "Beta", icon: "tag", colorHex: "#222222", parentId: null, orderIndex: 1 });

    openQuickLog();
    renderDrawer();

    await waitFor(() => expect(screen.getAllByTestId("leaf-chip").length).toBeGreaterThanOrEqual(2));
    const ids = screen
      .getAllByTestId("leaf-chip")
      .map((chip) => chip.getAttribute("data-category-id"));
    expect(ids.indexOf(a.id)).toBeLessThan(ids.indexOf(b.id));
  }, 30000);

  it("offline simulation: airplane-mode context saves identically (I20)", async () => {
    const { coffee } = await seedTaxonomyWithUsage();
    const user = userEvent.setup();
    openQuickLog();
    renderDrawer();

    await waitFor(() => expect(screen.getByTestId("numpad")).toBeInTheDocument());
    await user.click(screen.getByTestId("key-4"));
    await user.click(screen.getByTestId("key-5"));

    // Airplane mode: no network APIs exist on this path at all. Simulate by
    // stubbing fetch to explode — the save must succeed untouched.
    const fetchSpy = vi.fn().mockRejectedValue(new Error("network disabled"));
    vi.stubGlobal("fetch", fetchSpy);

    try {
      await user.click(
        screen.getAllByTestId("leaf-chip").find((chip) =>
          chip.getAttribute("data-category-id") === coffee.id
        )!
      );
      await waitFor(() =>
        expect(useAppStore.getState().activeDrawer).toBeNull()
      );
      const rows = await repo.getTransactionsByDate(TODAY);
      expect(rows.some((t) => t.amountCents === 4500)).toBe(true); // "45" → 4500¢
      expect(fetchSpy).not.toHaveBeenCalled(); // zero network calls, ever
    } finally {
      vi.unstubAllGlobals();
    }
  }, 30000);

  it("zero amount + chip tap refuses to save (error path, no row)", async () => {
    const { coffee } = await seedTaxonomyWithUsage();
    const user = userEvent.setup();
    openQuickLog();
    renderDrawer();
    await waitFor(() => expect(screen.getAllByTestId("leaf-chip").length).toBeGreaterThan(0));

    await user.click(screen.getAllByTestId("leaf-chip")[0]);

    // Drawer stays open; nothing persisted.
    expect(useAppStore.getState().activeDrawer).not.toBeNull();
    const rows = await repo.getTransactionsByDate(TODAY);
    expect(rows.filter((t) => t.categoryId === coffee.id)).toHaveLength(0);
  }, 30000);

  it("prefilled date writes to THAT day (FR-DAY-03 contract)", async () => {
    const { coffee } = await seedTaxonomyWithUsage();
    const user = userEvent.setup();
    openQuickLog("2026-07-31");
    renderDrawer();

    await waitFor(() => expect(screen.getByTestId("numpad")).toBeInTheDocument());
    await user.click(screen.getByTestId("key-9"));
    await user.click(
      screen.getAllByTestId("leaf-chip").find((chip) =>
        chip.getAttribute("data-category-id") === coffee.id
      )!
    );

    const julyRows = await repo.getTransactionsByDate("2026-07-31");
    expect(julyRows.some((t) => t.amountCents === 900)).toBe(true);
  }, 30000);

  it("P0-03: FAB open ignores the last viewed day and saves to TODAY", async () => {
    const { coffee } = await seedTaxonomyWithUsage();
    const user = userEvent.setup();
    // User browsed a past day, closed it, then hit the FAB.
    useAppStore.setState({ activeDate: "2026-08-02", activeMonth: "2026-08" });
    openQuickLog();
    renderDrawer();

    await waitFor(() => expect(screen.getByTestId("numpad")).toBeInTheDocument());
    expect(screen.getByTestId("quick-log-date")).toHaveAttribute("data-today", "true");
    expect(screen.getByTestId("quick-log-date")).toHaveTextContent("Today");

    await user.click(screen.getByTestId("key-7"));
    await user.click(
      screen.getAllByTestId("leaf-chip").find((chip) =>
        chip.getAttribute("data-category-id") === coffee.id
      )!
    );

    await waitFor(async () => {
      const rows = await repo.getTransactionsByDate(TODAY);
      expect(rows.some((t) => t.amountCents === 700)).toBe(true);
    });
    expect(
      (await repo.getTransactionsByDate("2026-08-02")).some((t) => t.amountCents === 700)
    ).toBe(false);
  }, 30000);

  it("P0-03: a back-dated open is flagged as not today", async () => {
    await seedTaxonomyWithUsage();
    openQuickLog("2026-07-31");
    renderDrawer();
    await waitFor(() => expect(screen.getByTestId("numpad")).toBeInTheDocument());
    const pill = screen.getByTestId("quick-log-date");
    expect(pill).toHaveAttribute("data-today", "false");
    expect(pill).toHaveTextContent("Fri, Jul 31");
    expect(pill).toHaveTextContent("(not today)");
  }, 30000);

  it("#12: amount-only Save persists to the system Uncategorized category", async () => {
    await seedTaxonomyWithUsage();
    const user = userEvent.setup();
    openQuickLog();
    renderDrawer();

    await waitFor(
      () => expect(screen.getAllByTestId("leaf-chip").length).toBeGreaterThan(0),
      { timeout: 10_000 }
    );
    await user.click(screen.getByTestId("key-1"));
    await user.click(screen.getByTestId("key-2"));

    const save = await waitFor(
      () => {
        const button = screen.getByTestId("quick-log-save-button");
        expect(button).toBeEnabled();
        return button;
      },
      { timeout: 10_000 }
    );
    await user.click(save);

    await waitFor(() => expect(useAppStore.getState().activeDrawer).toBeNull(), {
      timeout: 10_000,
    });
    await waitFor(
      async () => {
        const rows = await repo.getTransactionsByDate(TODAY);
        const saved = rows.find((t) => t.amountCents === 1200);
        expect(saved).toBeDefined();
        const system = (await repo.getAllCategoryNodes()).find(
          (node) => node.systemKey === "uncategorized"
        );
        expect(system).toBeDefined();
        expect(saved!.categoryId).toBe(system!.id);
        expect(system!.monthlyBudgetCapCents).toBeUndefined();
        const tree = await repo.getCategoryTree("2026-08");
        expect(
          tree.find((node) => node.systemKey === "uncategorized")
            ?.totalMonthlySpentCents
        ).toBe(1200);
      },
      { timeout: 10_000 }
    );
  }, 30000);

  it("P1-08b: prefill category arrives selected with the save row ready", async () => {    const { coffee } = await seedTaxonomyWithUsage();
    const user = userEvent.setup();
    act(() =>
      useAppStore.getState().openQuickLog(undefined, coffee.id)
    );
    renderDrawer();

    await waitFor(() => expect(screen.getByTestId("numpad")).toBeInTheDocument());
    // No chip tap needed — the save row is visible immediately.
    const save = await waitFor(() =>
      screen.getByTestId("quick-log-save-button")
    );
    expect(save).toBeInTheDocument();
    await user.click(screen.getByTestId("key-7"));
    await user.click(save);
    await waitFor(async () => {
      const rows = await repo.getTransactionsByDate(TODAY);
      expect(
        rows.some(
          (t) => t.amountCents === 700 && t.categoryId === coffee.id
        )
      ).toBe(true);
    });
  }, 30000);

  it("offscreen save offers View saved day and Undo without changing the viewed month first", async () => {
    const { coffee } = await seedTaxonomyWithUsage();
    const toastSpy = toastMock;
    toastSpy.mockClear();
    const user = userEvent.setup();
    openQuickLog("2026-07-31");
    renderDrawer();

    await waitFor(() => expect(screen.getByTestId("numpad")).toBeInTheDocument());
    await user.click(screen.getByTestId("key-4"));
    await user.click(screen.getByTestId("key-5"));
    await user.click(screen.getByTestId("key-0"));
    await user.click(
      screen.getAllByTestId("leaf-chip").find((chip) =>
        chip.getAttribute("data-category-id") === coffee.id
      )!
    );

    await waitFor(() => expect(toastSpy).toHaveBeenCalled());
    const [message, options] = toastSpy.mock.calls.at(-1)! as unknown as [
      string,
      {
        duration: number;
        action: { label: string; onClick: () => void };
        cancel: { label: string; onClick: () => void };
      },
    ];
    expect(message).toContain("Cafes & Coffee");
    expect(message).toContain("Fri, Jul 31");
    expect(message).toMatch(/450\.00/);
    expect(options.duration).toBe(5000);
    expect(options.action.label).toBe("Undo");
    expect(options.cancel.label).toBe("View saved day");
    expect(useAppStore.getState().activeMonth).toBe("2026-08");
    act(() => options.cancel.onClick());
    expect(useAppStore.getState()).toMatchObject({
      activeDate: "2026-07-31", activeMonth: "2026-07", viewMode: "month",
    });

    expect((await repo.getTransactionsByDate("2026-07-31")).some((t) => t.amountCents === 45000)).toBe(true);
    act(() => options.action.onClick());
    await waitFor(async () => {
      const rows = await repo.getTransactionsByDate("2026-07-31");
      expect(rows.some((t) => t.amountCents === 45000)).toBe(false);
    });
  }, 30000);

  it("a delayed save cannot close a newly opened Quick-Log session", async () => {
    const user = userEvent.setup();
    let releaseSave!: () => void;
    const pending = new Promise<void>((resolve) => { releaseSave = resolve; });
    const persist = DexieRepository.prototype.addTransaction;
    const save = vi.spyOn(DexieRepository.prototype, "addTransaction")
      .mockImplementationOnce(async function (this: DexieRepository, transaction) {
        await pending;
        return persist.call(this, transaction);
      });
    openQuickLog();
    renderDrawer();
    await screen.findByTestId("numpad");
    await user.click(screen.getByTestId("key-4"));
    await user.click(screen.getByTestId("key-2"));
    await user.click(screen.getByTestId("quick-log-save-button"));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(await repo.getTransactionsByDate(TODAY)).toHaveLength(0);
    expect(useAppStore.getState().activeDrawer?.name).toBe("quick-log");

    act(() => useAppStore.getState().closeDrawer());
    openQuickLog();
    const newSession = useAppStore.getState().activeDrawer;
    await screen.findByTestId("numpad");
    await user.click(screen.getByTestId("key-7"));
    act(() => releaseSave());

    await waitFor(() => expect(toastMock).toHaveBeenCalled(), { timeout: 10000 });
    expect(useAppStore.getState().activeDrawer).toBe(newSession);
    expect(screen.getByTestId("amount-display")).toHaveTextContent("7");
    expect(await repo.getTransactionsByDate(TODAY)).toEqual([
      expect.objectContaining({ amountCents: 4200 }),
    ]);
    expect(save).toHaveBeenCalledTimes(1);
  }, 30000);

  it("a failed first save preserves its amount and invitation eligibility, then retries", async () => {
    const user = userEvent.setup();
    const save = vi.spyOn(DexieRepository.prototype, "addTransaction")
      .mockRejectedValueOnce(new Error("Expense write failed"));
    openQuickLog();
    renderDrawer();
    await screen.findByTestId("numpad");
    await user.click(screen.getByTestId("key-4"));
    await user.click(screen.getByTestId("key-2"));
    await user.click(screen.getByTestId("quick-log-save-button"));

    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith("Expense write failed"));
    expect(useAppStore.getState().activeDrawer?.name).toBe("quick-log");
    expect(screen.getByTestId("amount-display")).toHaveTextContent("42");
    expect(screen.getByTestId("quick-log-save-button")).toBeEnabled();
    expect(await repo.getTransactionsByDate(TODAY)).toHaveLength(0);
    expect((await repo.getSettings()).onboardingCompletedAt).toBeUndefined();

    save.mockRestore();
    await user.click(screen.getByTestId("quick-log-save-button"));
    await waitFor(() => expect(useAppStore.getState().activeDrawer).toBeNull(), { timeout: 10000 });
    expect(await repo.getTransactionsByDate(TODAY)).toEqual([
      expect.objectContaining({ amountCents: 4200 }),
    ]);
    expect((await repo.getSettings()).onboardingCompletedAt).toBeDefined();
  }, 30000);

  it("P1-10: typed digits enter with motion and the old value exits", async () => {
    await seedTaxonomyWithUsage();
    const user = userEvent.setup();
    openQuickLog();
    renderDrawer();

    await waitFor(() => expect(screen.getByTestId("numpad")).toBeInTheDocument());
    await user.click(screen.getByTestId("key-4"));
    const entered = within(screen.getByTestId("amount-display")).getByText("4");
    expect(entered.className).toContain("digit-enter");
    // The exiting value lingers briefly under the entering one.
    await waitFor(() =>
      expect(
        document.querySelector(".digit-exit")
      ).not.toBeNull()
    );
    expect(document.querySelector(".digit-exit")!.textContent).toBe("0");
  }, 30000);

  it("P1-10: rejected presses shake the amount (grammar ceiling)", async () => {
    await seedTaxonomyWithUsage();
    const user = userEvent.setup();
    openQuickLog();
    renderDrawer();

    await waitFor(() => expect(screen.getByTestId("numpad")).toBeInTheDocument());
    // Fill all 9 integer places, then one rejected press.
    for (const key of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "9"]) {
      await user.click(screen.getByTestId(`key-${key}`));
    }
    await waitFor(() =>
      expect(screen.getByTestId("amount-display").className).toContain("shake")
    );
  }, 30000);
});

describe("SmartLeafChips", () => {
  it("scorer output maps 1:1 onto rendered chip order", async () => {
    const { coffee, groceries, transit } = await seedTaxonomyWithUsage();
    const logs = await getDatabase().transactions.toArray();
    const ranked = computeLeafShortcuts(logs, await repo.getAllCategoryNodes(), 6);
    expect(ranked[0]?.id).toBe(coffee.id); // heaviest recent usage wins

    const user = userEvent.setup();
    let selected: string | null = null;
    render(
      <SmartLeafChips
        chips={ranked}
        onSelect={(c) => {
          selected = c.id;
        }}
      />
    );
    await user.click(screen.getAllByTestId("leaf-chip")[1]);
    expect(selected).toBe(groceries.id ?? selected);

    // All three leaves present, scorer order preserved.
    const ids = screen.getAllByTestId("leaf-chip").map((c) => c.getAttribute("data-category-id"));
    expect(ids[0]).toBe(coffee.id);
    expect(ids.indexOf(groceries.id)).toBeLessThan(ids.indexOf(transit.id));
  });

  it("undefined chips hold skeleton geometry; empty pool shows guidance copy", () => {
    const { rerender } = render(<SmartLeafChips chips={undefined} onSelect={() => undefined} />);
    expect(screen.queryByTestId("leaf-chip")).not.toBeInTheDocument();

    rerender(<SmartLeafChips chips={[]} onSelect={() => undefined} />);
    expect(screen.getByText(/No categories yet/i)).toBeInTheDocument();
  });
});
async function seedCappedCategory(
  name: string,
  capCents: number,
  parentId: string | null = null
) {
  return repo.addCategoryNode({
    name,
    icon: "tag",
    colorHex: "#FF9500",
    parentId,
    orderIndex: 0,
    monthlyBudgetCapCents: capCents > 0 ? capCents : undefined,
  });
}

async function setMonthBudget(monthYear: string, totalBudgetCapCents: number) {
  await repo.setMonthlyBudget({ monthYear, totalBudgetCapCents });
}

describe("QuickLogDrawer — saved overspend notice (#21)", () => {
  async function enterAmount(digits: string, date?: string) {
    const user = userEvent.setup();
    openQuickLog(date);
    renderDrawer();
    await screen.findByTestId("numpad");
    for (const digit of digits) await user.click(screen.getByTestId(`key-${digit}`));
    return user;
  }

  async function expectSavedNotice(pattern?: RegExp) {
    await waitFor(() => expect(useAppStore.getState().activeDrawer).toBeNull());
    await waitFor(() => expect(toastMock).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("overspend-confirm")).not.toBeInTheDocument();
    const options = toastMock.mock.calls[0][1] as { description?: string; action: { label: string } };
    if (pattern) expect(options.description).toMatch(pattern);
    else expect(options.description).toBeUndefined();
    expect(options.action.label).toBe("Undo");
    return options;
  }

  it("saves a chip crossing once and includes the category notice in its existing toast", async () => {
    const coffee = await seedCappedCategory("Cafes & Coffee", 40_000);
    const user = await enterAmount("500");
    await waitFor(() => expect(screen.getAllByTestId("leaf-chip").some(
      (chip) => chip.getAttribute("data-category-id") === coffee.id
    )).toBe(true));
    await user.click(screen.getAllByTestId("leaf-chip").find(
      (chip) => chip.getAttribute("data-category-id") === coffee.id
    )!);
    await expectSavedNotice(/Cafes & Coffee.*100\.00.*category target/);
    expect(await repo.getTransactionsByDate(TODAY)).toEqual([
      expect.objectContaining({ amountCents: 50_000, categoryId: coffee.id }),
    ]);
  }, 30000);

  it("saves amount-only entries to Uncategorized and informs about the month", async () => {
    await setMonthBudget("2026-08", 10_000);
    const user = await enterAmount("200");
    await user.click(screen.getByTestId("quick-log-save-button"));
    await expectSavedNotice(/August.*100\.00.*over budget/);
    const system = (await repo.getAllCategoryNodes()).find((node) => node.systemKey === "uncategorized");
    expect(system).toBeDefined();
    expect(await repo.getTransactionsByDate(TODAY)).toEqual([
      expect.objectContaining({ amountCents: 20_000, categoryId: system!.id }),
    ]);
  }, 30000);

  it("keeps an exact-boundary save quiet", async () => {
    await setMonthBudget("2026-08", 10_000);
    const user = await enterAmount("100");
    await user.click(screen.getByTestId("quick-log-save-button"));
    await expectSavedNotice();
    expect(await repo.getTransactionsByDate(TODAY)).toHaveLength(1);
  }, 30000);

  it("does not repeat a notice for an already-over month", async () => {
    await setMonthBudget("2026-08", 10_000);
    const coffee = await seedCappedCategory("Coffee", 0);
    await repo.addTransaction({ amountCents: 15_000, type: "expense", date: TODAY, categoryId: coffee.id, isRecurring: false });
    const user = await enterAmount("100");
    await user.click(screen.getByTestId("quick-log-save-button"));
    await expectSavedNotice();
    expect(await repo.getTransactionsByDate(TODAY)).toHaveLength(2);
  }, 30000);

  it("saves a browser-selected leaf without a second tap and prioritizes the month notice", async () => {
    await setMonthBudget("2026-08", 10_000);
    const food = await seedCappedCategory("Food", 0);
    const coffee = await seedCappedCategory("Coffee", 40_000, food.id);
    const user = await enterAmount("500");
    await user.click(screen.getByTestId("browse-toggle"));
    await user.click((await screen.findAllByTestId("browse-parent")).find(
      (button) => button.getAttribute("data-category-id") === food.id
    )!);
    await user.click((await screen.findAllByTestId("browse-leaf")).find(
      (button) => button.getAttribute("data-category-id") === coffee.id
    )!);
    const options = await expectSavedNotice(/August.*400\.00.*over budget/);
    expect(options.description).not.toContain("Coffee");
    expect(await repo.getTransactionsByDate(TODAY)).toHaveLength(1);
  }, 30000);

  it("uses the backdated transaction's month", async () => {
    await setMonthBudget("2026-07", 10_000);
    const user = await enterAmount("200", "2026-07-15");
    await user.click(screen.getByTestId("quick-log-save-button"));
    await expectSavedNotice(/July.*100\.00.*over budget/);
    expect(await repo.getTransactionsByDate("2026-07-15")).toHaveLength(1);
    expect(await repo.getTransactionsByDate(TODAY)).toHaveLength(0);
  }, 30000);

  it("still saves and reports success when the budget diagnostic fails", async () => {
    await setMonthBudget("2026-08", 10_000);
    const user = await enterAmount("200");
    vi.spyOn(DexieRepository.prototype, "getTransactionsByMonth").mockRejectedValue(new Error("Diagnostic unavailable"));
    await user.click(screen.getByTestId("quick-log-save-button"));
    await expectSavedNotice();
    expect(toastMock.error).not.toHaveBeenCalled();
    expect(await repo.getTransactionsByDate(TODAY)).toHaveLength(1);
  }, 30000);

  it("closes before a delayed diagnostic and never closes a reopened drawer", async () => {
    await setMonthBudget("2026-08", 10_000);
    const user = await enterAmount("200");
    let release!: () => void;
    let started = false;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const readMonth = DexieRepository.prototype.getTransactionsByMonth;
    vi.spyOn(DexieRepository.prototype, "getTransactionsByMonth").mockImplementation(
      async function (this: DexieRepository, month: string) {
        started = true;
        await gate;
        return readMonth.call(this, month);
      }
    );
    await user.click(screen.getByTestId("quick-log-save-button"));
    await waitFor(() => expect(started).toBe(true));
    expect(useAppStore.getState().activeDrawer).toBeNull();
    expect(await repo.getTransactionsByDate(TODAY)).toHaveLength(1);
    openQuickLog();
    const newSession = useAppStore.getState().activeDrawer;
    await screen.findByTestId("numpad");
    expect(screen.getByTestId("quick-log-save-button")).toHaveAttribute("aria-busy", "false");
    await act(async () => { release(); });
    await waitFor(() => expect(toastMock).toHaveBeenCalledTimes(1));
    expect(useAppStore.getState().activeDrawer).toBe(newSession);
    expect(screen.getByTestId("amount-display")).toHaveTextContent("0");
    expect(screen.queryByTestId("overspend-confirm")).not.toBeInTheDocument();
    expect(await repo.getTransactionsByDate(TODAY)).toHaveLength(1);
  }, 30000);
});

describe("QuickLogDrawer — large-amount confirmation (#20)", () => {
  async function enterDigits(digits: string) {
    const user = userEvent.setup();
    openQuickLog();
    renderDrawer();
    await screen.findByTestId("numpad");
    for (const digit of digits) {
      await user.click(screen.getByTestId(`key-${digit}`));
    }
    return user;
  }

  it("keeps below-threshold chip taps single-tap without confirmation", async () => {
    const { coffee } = await seedTaxonomyWithUsage();
    const user = await enterDigits("9999");

    await waitFor(() =>
      expect(
        screen
          .getAllByTestId("leaf-chip")
          .some((chip) => chip.getAttribute("data-category-id") === coffee.id)
      ).toBe(true)
    );
    await user.click(
      screen
        .getAllByTestId("leaf-chip")
        .find((chip) => chip.getAttribute("data-category-id") === coffee.id)!
    );

    expect(screen.queryByTestId("large-amount-confirm")).not.toBeInTheDocument();
    await waitFor(() => expect(useAppStore.getState().activeDrawer).toBeNull());
    const rows = await repo.getTransactionsByDate(TODAY);
    expect(rows).toEqual([
      expect.objectContaining({ amountCents: 999_900, categoryId: coffee.id }),
    ]);
  }, 30000);

  it("gates at-or-above INR default (10000), restores edit state on Back/Escape without preselecting chip, and saves on Confirm", async () => {
    const { coffee } = await seedTaxonomyWithUsage();
    const food = await seedCappedCategory("Food", 0);
    const dining = await seedCappedCategory("Dining", 0, food.id);
    const user = await enterDigits("10000");

    await waitFor(() =>
      expect(
        screen
          .getAllByTestId("leaf-chip")
          .some((chip) => chip.getAttribute("data-category-id") === coffee.id)
      ).toBe(true)
    );
    const targetChip = screen
      .getAllByTestId("leaf-chip")
      .find((chip) => chip.getAttribute("data-category-id") === coffee.id)!;
    await user.click(targetChip);

    const confirm = await screen.findByTestId("large-amount-confirm");
    expect(confirm).toBeInTheDocument();
    expect(screen.getByTestId("large-amount-confirm-amount")).toHaveTextContent(/10,000\.00/);
    expect(screen.getByTestId("large-amount-confirm-category")).toHaveTextContent("Cafes & Coffee");
    expect(await repo.getTransactionsByDate(TODAY)).toHaveLength(0);

    await waitFor(() =>
      expect(screen.getByTestId("large-amount-confirm-cancel")).toHaveFocus()
    );

    // Escape cancels confirmation without closing Quick-Log, restores trigger focus, and leaves chip unselected.
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByTestId("large-amount-confirm")).not.toBeInTheDocument()
    );
    expect(useAppStore.getState().activeDrawer).toEqual({ name: "quick-log" });
    expect(screen.getByTestId("amount-display")).toHaveTextContent("10000");
    const chip = screen
      .getAllByTestId("leaf-chip")
      .find((item) => item.getAttribute("data-category-id") === coffee.id)!;
    expect(chip).not.toHaveClass("ring-accent");
    await waitFor(() => expect(chip).toHaveFocus());
    expect(await repo.getTransactionsByDate(TODAY)).toHaveLength(0);

    // Trigger via explicit Save Expense while activeElement is document.body -> fallback restores Save button focus.
    const saveBtn = screen.getByTestId("quick-log-save-button");
    (document.activeElement as HTMLElement | null)?.blur?.();
    fireEvent.click(saveBtn);
    expect(await screen.findByTestId("large-amount-confirm-category")).toHaveTextContent(
      "Uncategorized"
    );
    await user.click(screen.getByTestId("large-amount-confirm-cancel"));
    await waitFor(() =>
      expect(screen.queryByTestId("large-amount-confirm")).not.toBeInTheDocument()
    );
    await waitFor(() =>
      expect(screen.getByTestId("quick-log-save-button")).toHaveFocus()
    );

    // Browse leaf path also triggers confirmation and commits on Confirm & Save.
    await user.click(screen.getByTestId("browse-toggle"));
    await user.click(
      (await screen.findAllByTestId("browse-parent")).find(
        (button) => button.getAttribute("data-category-id") === food.id
      )!
    );
    await user.click(
      (await screen.findAllByTestId("browse-leaf")).find(
        (button) => button.getAttribute("data-category-id") === dining.id
      )!
    );
    expect(await screen.findByTestId("large-amount-confirm-category")).toHaveTextContent(
      "Dining"
    );

    await user.click(screen.getByTestId("large-amount-confirm-save"));
    await waitFor(() => expect(useAppStore.getState().activeDrawer).toBeNull());
    await waitFor(() => expect(toastMock).toHaveBeenCalledTimes(1));
    expect(await repo.getTransactionsByDate(TODAY)).toEqual([
      expect.objectContaining({ amountCents: 1_000_000, categoryId: dining.id }),
    ]);
  }, 30000);

  it("uses USD currency-aware default ($200) and skips confirmation when threshold is 0", async () => {
    await repo.clearAllData();
    await repo.updateSettings({
      currencyCode: "USD",
      currencyConfirmedAt: "2026-08-01T00:00:00.000Z",
    });
    const cat = await repo.addCategoryNode({
      name: "Cafes & Coffee",
      icon: "coffee",
      colorHex: "#FF9500",
      parentId: null,
      orderIndex: 0,
    });

    const user = await enterDigits("200");
    await user.click(screen.getByTestId("quick-log-save-button"));
    expect(await screen.findByTestId("large-amount-confirm")).toBeInTheDocument();
    expect(screen.getByTestId("large-amount-confirm-amount")).toHaveTextContent("$200.00");

    // Live settings update to 0 dismisses the active confirmation without clicking cancel.
    await repo.updateSettings({ largeAmountConfirmThresholdCents: 0 });
    await waitFor(() =>
      expect(screen.queryByTestId("large-amount-confirm")).not.toBeInTheDocument()
    );

    await user.click(screen.getByTestId("quick-log-save-button"));
    expect(screen.queryByTestId("large-amount-confirm")).not.toBeInTheDocument();
    await waitFor(() => expect(useAppStore.getState().activeDrawer).toBeNull());
    const rows = await repo.getTransactionsByDate(TODAY);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.amountCents).toBe(20_000);
    expect(rows[0]!.categoryId).not.toBe(cat.id); // saved as Uncategorized
  }, 30000);
});
