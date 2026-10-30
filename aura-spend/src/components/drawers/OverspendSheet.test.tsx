import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { KpiCard } from "@/components/calendar/KpiCard";
import { OverspendSheet } from "./OverspendSheet";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useAppStore } from "@/stores/useAppStore";

const TODAY = "2026-08-14";
const MONTH = "2026-08";

let repo: DexieRepository;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
  await repo.updateSettings({ currencyConfirmedAt: "2026-08-01T00:00:00.000Z" });
  await repo.updateSettings({ currencyCode: "USD" });
  useAppStore.setState({
    activeMonth: MONTH,
    activeDate: TODAY,
    activeDrawer: null,
  });
  window.localStorage.clear();
});

async function seedParent(
  name: string,
  orderIndex: number,
  capCents: number | undefined,
  spentCents: number
): Promise<string> {
  const node = await repo.addCategoryNode({
    name,
    icon: "utensils",
    colorHex: "#34C759",
    parentId: null,
    orderIndex,
    ...(capCents === undefined ? {} : { monthlyBudgetCapCents: capCents }),
  });
  if (spentCents > 0) {
    await repo.addTransaction({
      amountCents: spentCents,
      type: "expense",
      date: "2026-08-03",
      categoryId: node.id,
      isRecurring: false,
    });
  }
  return node.id;
}

/** Month-budget cap: the KPI chip only renders once the month has a cap. */
async function seedMonthBudget(capCents: number): Promise<void> {
  await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: capCents });
}

function renderCardAndSheet() {
  return render(
    <StorageProvider repository={repo}>
      <KpiCard yearMonth={MONTH} todayIso={TODAY} />
      <OverspendSheet />
    </StorageProvider>
  );
}

async function openMonthlyEditor(user: ReturnType<typeof userEvent.setup>) {
  await waitFor(() =>
    expect(screen.getByTestId("monthly-budget-edit")).toBeEnabled()
  );
  await user.click(await screen.findByTestId("monthly-budget-edit", {}, { timeout: 10000 }));
  return screen.findByTestId("monthly-budget-input", {}, { timeout: 10000 });
}

describe("OverspendSheet (P2-09)", () => {
  it("over chip is a button that opens the sheet with the over driver", async () => {
    const user = userEvent.setup();
    const vibrate = vi.fn().mockReturnValue(true);
    const original = navigator.vibrate;
    navigator.vibrate = vibrate;
    try {
      await seedMonthBudget(4000);
      const foodId = await seedParent("Food", 0, 100, 4250);
      renderCardAndSheet();

      const chip = await screen.findByTestId("kpi-chip");
      await waitFor(() => expect(chip).toHaveTextContent(/over/));
      expect(chip.tagName).toBe("BUTTON");

      await user.click(chip);
      // P2-10 follow-up: the chip tap ticks.
      expect(vibrate).toHaveBeenCalledWith(8);
      await screen.findByTestId("overspend-sheet");
      const row = await screen.findByTestId(`overspend-row-${foodId}`);
      expect(row).toHaveTextContent("Food");
      expect(row).toHaveTextContent(/over/);
    } finally {
      navigator.vibrate = original;
    }
  });

  it("under-budget chip stays a non-interactive span", async () => {
    await repo.setMonthlyBudget({
      monthYear: MONTH,
      totalBudgetCapCents: 40000,
    });
    await seedParent("Food", 0, undefined, 14250);
    renderCardAndSheet();

    const chip = await screen.findByTestId("kpi-chip");
    await waitFor(() => expect(chip).toHaveTextContent(/left/));
    expect(chip.tagName).toBe("SPAN");
  });

  it("drivers rank biggest overage first", async () => {
    const user = userEvent.setup();
    await seedMonthBudget(4000);
    const foodId = await seedParent("Food", 0, 100, 4250); // over by 4150
    const billsId = await seedParent("Bills", 1, 5000, 9000); // over by 4000
    renderCardAndSheet();

    await user.click(await screen.findByTestId("kpi-chip"));
    await screen.findByTestId("overspend-sheet");
    await screen.findByTestId(`overspend-row-${foodId}`);
    await screen.findByTestId(`overspend-row-${billsId}`);
    const rows = screen.getAllByTestId(/overspend-row-/);
    expect(rows.map((r) => r.getAttribute("data-testid"))).toEqual([
      `overspend-row-${foodId}`,
      `overspend-row-${billsId}`,
    ]);
  });

  it("raising the cap clears the row live", async () => {
    const user = userEvent.setup();
    const vibrate = vi.fn().mockReturnValue(true);
    const original = navigator.vibrate;
    navigator.vibrate = vibrate;
    try {
      await seedMonthBudget(4000);
      const foodId = await seedParent("Food", 0, 100, 4250);
      renderCardAndSheet();

      await user.click(await screen.findByTestId("kpi-chip"));
      await screen.findByTestId(`overspend-row-${foodId}`);
      await user.click(screen.getByTestId(`overspend-edit-${foodId}`));
      const cap = screen.getByTestId(`overspend-cap-${foodId}`);
      await user.clear(cap);
      await user.type(cap, "100");
      await user.click(screen.getByTestId(`overspend-save-${foodId}`));

      await waitFor(() =>
        expect(
          screen.queryByTestId(`overspend-row-${foodId}`)
        ).not.toBeInTheDocument()
      );
      // P2-10 follow-up: the cap save commits. Asserted AFTER the row
      // clears: handleSave awaits the Dexie write before firing, so an
      // eager assert races the async save (and the late fire would then
      // hit the finally-restored navigator).
      expect(vibrate).toHaveBeenCalledWith(16);
      expect(
        await screen.findByText(/The month is over budget even though no root category target is exceeded/)
      ).toBeInTheDocument();
    } finally {
      navigator.vibrate = original;
    }
  });

  it.each([10000, undefined])(
    "unchanged Save preserves own cap %s and capped-child rollup",
    async (ownCap) => {
      const user = userEvent.setup();
      await seedMonthBudget(4000);
      const foodId = await seedParent("Food", 0, ownCap, 30000);
      const child = await repo.addCategoryNode({
        name: "Groceries", icon: "tag", colorHex: "#34C759",
        parentId: foodId, orderIndex: 0, monthlyBudgetCapCents: 6500,
      });
      renderCardAndSheet();
      await user.click(await screen.findByTestId("kpi-chip"));
      await user.click(await screen.findByTestId(`overspend-edit-${foodId}`));
      expect(screen.getByTestId(`overspend-cap-${foodId}`)).toHaveValue(
        ownCap === undefined ? "" : "100"
      );
      await user.click(screen.getByTestId(`overspend-save-${foodId}`));
      await waitFor(() =>
        expect(screen.queryByTestId(`overspend-cap-${foodId}`)).not.toBeInTheDocument()
      );
      const [parent] = await repo.getCategoryTree(MONTH);
      expect(parent!.monthlyBudgetCapCents).toBe(ownCap);
      expect(parent!.totalBudgetCapCents).toBe(ownCap ?? 6500);
      expect(parent!.children.find((n) => n.id === child.id)!.monthlyBudgetCapCents).toBe(6500);
    }
  );

  it.each(["200", ""])("editing own cap to '%s' preserves child caps", async (input) => {
    const user = userEvent.setup();
    await seedMonthBudget(4000);
    const foodId = await seedParent("Food", 0, 10000, 30000);
    await repo.addCategoryNode({
      name: "Groceries", icon: "tag", colorHex: "#34C759",
      parentId: foodId, orderIndex: 0, monthlyBudgetCapCents: 6500,
    });
    renderCardAndSheet();
    await user.click(await screen.findByTestId("kpi-chip"));
    await user.click(await screen.findByTestId(`overspend-edit-${foodId}`));
    const cap = screen.getByTestId(`overspend-cap-${foodId}`);
    await user.clear(cap);
    if (input !== "") await user.type(cap, input);
    await user.click(screen.getByTestId(`overspend-save-${foodId}`));
    await waitFor(() =>
      expect(screen.queryByTestId(`overspend-cap-${foodId}`)).not.toBeInTheDocument()
    );
    const [parent] = await repo.getCategoryTree(MONTH);
    expect(parent!.monthlyBudgetCapCents).toBe(input === "" ? undefined : 20000);
    expect(parent!.totalBudgetCapCents).toBe(input === "" ? 6500 : 20000);
    expect(parent!.children[0]!.monthlyBudgetCapCents).toBe(6500);
  });

  it("invalid cap disables save", async () => {
    const user = userEvent.setup();
    await seedMonthBudget(4000);
    const foodId = await seedParent("Food", 0, 100, 4250);
    renderCardAndSheet();

    await user.click(await screen.findByTestId("kpi-chip"));
    await screen.findByTestId(`overspend-row-${foodId}`);
    await user.click(screen.getByTestId(`overspend-edit-${foodId}`));
    const cap = screen.getByTestId(`overspend-cap-${foodId}`);
    await user.clear(cap);
    await user.type(cap, "12.555");
    expect(screen.getByTestId(`overspend-save-${foodId}`)).toBeDisabled();
  });

  it("empty state offers Done, which closes the sheet", async () => {
    const user = userEvent.setup();
    await seedParent("Food", 0, undefined, 4250);
    renderCardAndSheet();

    useAppStore.getState().openOverspend(MONTH);
    expect(
      await screen.findByText("No root categories exceed their targets.")
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() =>
      expect(screen.queryByTestId("overspend-sheet")).not.toBeInTheDocument()
    );
  });

  it("openOverspend carries only the month key (no entities in the store)", () => {
    useAppStore.getState().openOverspend(MONTH);
    expect(useAppStore.getState().activeDrawer).toEqual({
      name: "overspend",
      month: MONTH,
    });
    useAppStore.getState().closeDrawer();
    expect(useAppStore.getState().activeDrawer).toBeNull();
  });

  it("edits the drawer month's overall budget live and preserves other budget fields/months", async () => {
    const user = userEvent.setup();
    await repo.setMonthlyBudget({ monthYear: MONTH, totalBudgetCapCents: 4000, dailyBurnCapCents: 250, paydayStartDay: 5 });
    await repo.setMonthlyBudget({ monthYear: "2026-09", totalBudgetCapCents: 9999 });
    const foodId = await seedParent("Food", 0, 100, 4250);
    useAppStore.setState({ activeMonth: "2026-09" });
    useAppStore.getState().openOverspend(MONTH);
    renderCardAndSheet();
    await waitFor(() => expect(screen.getByTestId("monthly-budget-balance")).toHaveTextContent("$2.50"));
    await openMonthlyEditor(user);
    const input = screen.getByTestId("monthly-budget-input");
    expect(input).toHaveValue("40");
    await user.clear(input);
    await user.type(input, "100.25");
    await user.click(screen.getByTestId("monthly-budget-save"));
    await waitFor(() => expect(screen.getByTestId("monthly-budget-balance")).toHaveTextContent("left in monthly budget"));
    await waitFor(() => expect(screen.getByTestId("kpi-chip")).toHaveTextContent("left"));
    expect(screen.getByTestId("overspend-sheet")).toBeInTheDocument();
    expect(screen.getByTestId(`overspend-row-${foodId}`)).toBeInTheDocument();
    expect(await repo.getBudgetForMonth(MONTH)).toMatchObject({ totalBudgetCapCents: 10025, dailyBurnCapCents: 250, paydayStartDay: 5 });
    expect((await repo.getBudgetForMonth("2026-09"))!.totalBudgetCapCents).toBe(9999);
    expect((await repo.getCategoryTree(MONTH))[0]!.monthlyBudgetCapCents).toBe(100);
    await openMonthlyEditor(user);
    expect(screen.getByTestId("monthly-budget-input")).toHaveValue("100.25");
  });

  it("can set an overall budget when the selected month has none", async () => {
    const user = userEvent.setup();
    await seedParent("Food", 0, undefined, 4250);
    useAppStore.getState().openOverspend(MONTH);
    renderCardAndSheet();
    await waitFor(() => expect(screen.getByTestId("monthly-budget-summary")).toHaveTextContent("$42.50"));
    await openMonthlyEditor(user);
    expect(screen.getByTestId("monthly-budget-input")).toHaveValue("");
    await user.type(screen.getByTestId("monthly-budget-input"), "40");
    await user.click(screen.getByTestId("monthly-budget-save"));
    await waitFor(() => expect(screen.getByTestId("monthly-budget-balance")).toHaveTextContent("$2.50"));
    await screen.findByTestId("uncapped-contributors");
    expect((await repo.getBudgetForMonth(MONTH))!.totalBudgetCapCents).toBe(4000);
  });

  it("rejects empty, zero, negative, malformed and sub-cent monthly budgets", async () => {
    const user = userEvent.setup();
    await seedMonthBudget(4000);
    useAppStore.getState().openOverspend(MONTH);
    renderCardAndSheet();
    await waitFor(() => expect(screen.getByTestId("monthly-budget-summary")).toHaveTextContent("$40"));
    await openMonthlyEditor(user);
    const input = screen.getByTestId("monthly-budget-input");
    for (const value of ["", "0", "-10", "abc", "12.555"]) {
      await user.clear(input);
      if (value !== "") await user.type(input, value);
      expect(screen.getByTestId("monthly-budget-save")).toBeDisabled();
      expect(input).toHaveAttribute("aria-invalid", "true");
    }
    expect((await repo.getBudgetForMonth(MONTH))!.totalBudgetCapCents).toBe(4000);
  });

  it("shows uncapped rolled-up spend once in red and actual monthly overage, then clears contribution warnings live", async () => {
    const user = userEvent.setup();
    await seedMonthBudget(4000);
    const foodId = await seedParent("Food", 0, undefined, 1250);
    const child = await repo.addCategoryNode({ name: "Groceries", parentId: foodId, orderIndex: 0, icon: "tag", colorHex: "#34C759" });
    await repo.addTransaction({ amountCents: 3000, type: "expense", date: "2026-08-03", categoryId: child.id, isRecurring: false });
    const billsId = await seedParent("Bills", 1, 100, 1000);
    const idleId = await seedParent("Unused", 2, undefined, 0);
    renderCardAndSheet();
    await user.click(await screen.findByTestId("kpi-chip"));
    const contributors = await screen.findByTestId("uncapped-contributors");
    const row = within(contributors).getByTestId(`overspend-row-${foodId}`);
    expect(row).toHaveTextContent("No category cap");
    expect(row).toHaveTextContent("Contributes to monthly overspend");
    expect(within(row).getByText("spent").className).toContain("text-coral");
    expect(row).not.toHaveTextContent("of $0");
    expect(within(contributors).getAllByTestId(/overspend-row-/)).toHaveLength(1);
    expect(screen.queryByTestId(`overspend-row-${child.id}`)).not.toBeInTheDocument();
    expect(screen.queryByTestId(`overspend-row-${idleId}`)).not.toBeInTheDocument();
    expect(screen.getByTestId("monthly-budget-balance")).toHaveTextContent("$12.50");
    expect(screen.getByTestId("monthly-budget-balance")).toHaveTextContent("over monthly budget");
    await openMonthlyEditor(user);
    await user.clear(screen.getByTestId("monthly-budget-input"));
    await user.type(screen.getByTestId("monthly-budget-input"), "100");
    await user.click(screen.getByTestId("monthly-budget-save"));
    await waitFor(() => expect(screen.queryByTestId("uncapped-contributors")).not.toBeInTheDocument());
    expect(screen.getByTestId(`overspend-row-${billsId}`)).toBeInTheDocument();
    expect(screen.getByTestId("overspend-sheet")).toBeInTheDocument();
  });

  it.each([undefined, 0, 4250, 10000])("does not warn on uncapped spending when monthly cap is %s", async (cap) => {
    if (cap !== undefined) await seedMonthBudget(cap);
    await seedParent("Food", 0, undefined, 4250);
    useAppStore.getState().openOverspend(MONTH);
    renderCardAndSheet();
    await waitFor(() => expect(screen.getByTestId("monthly-budget-summary")).toHaveTextContent("$42.50"));
    await screen.findByText("No root categories exceed their targets.");
    expect(screen.queryByTestId("uncapped-contributors")).not.toBeInTheDocument();
    expect(screen.getByTestId("monthly-budget-edit")).toBeEnabled();
  });

  it("can add a cap to an uncapped contributor without changing the monthly limit", async () => {
    const user = userEvent.setup();
    await seedMonthBudget(4000);
    const foodId = await seedParent("Food", 0, undefined, 4250);
    renderCardAndSheet();
    await user.click(await screen.findByTestId("kpi-chip"));
    await screen.findByTestId("uncapped-contributors");
    await user.click(screen.getByTestId(`overspend-edit-${foodId}`));
    expect(screen.getByTestId(`overspend-cap-${foodId}`)).toHaveValue("");
    await user.type(screen.getByTestId(`overspend-cap-${foodId}`), "100");
    await user.click(screen.getByTestId(`overspend-save-${foodId}`));
    await waitFor(() => expect(screen.queryByTestId("uncapped-contributors")).not.toBeInTheDocument());
    expect((await repo.getCategoryTree(MONTH))[0]!.monthlyBudgetCapCents).toBe(10000);
    expect(screen.getByTestId("monthly-budget-balance")).toHaveTextContent("over monthly budget");
    expect((await repo.getBudgetForMonth(MONTH))!.totalBudgetCapCents).toBe(4000);
  });

  it("does not treat a parent with capped children as an uncapped subtree", async () => {
    const user = userEvent.setup();
    await seedMonthBudget(4000);
    const foodId = await seedParent("Food", 0, undefined, 4250);
    await repo.addCategoryNode({ name: "Groceries", parentId: foodId, orderIndex: 0, icon: "tag", colorHex: "#34C759", monthlyBudgetCapCents: 5000 });
    renderCardAndSheet();
    await user.click(await screen.findByTestId("kpi-chip"));
    await screen.findByText(/The month is over budget even though no root category target is exceeded/);
    expect(screen.queryByTestId("uncapped-contributors")).not.toBeInTheDocument();
  });

  it("explains all-capped month overage and persists notice dismissal without rewriting caps", async () => {
    const user = userEvent.setup();
    await seedMonthBudget(10000);
    await seedParent("Food", 0, 6000, 5500);
    await seedParent("Travel", 1, 6000, 5500);
    const before = await repo.getAllCategoryNodes();
    useAppStore.getState().openOverspend(MONTH);
    renderCardAndSheet();
    const allocation = await screen.findByTestId("month-allocation", {}, { timeout: 10000 });
    expect(allocation).toHaveTextContent("Root category targets exceed the month budget by");
    expect(allocation).toHaveTextContent("$20");
    await waitFor(() => expect(screen.getByTestId("monthly-budget-balance")).toHaveTextContent("$10"));
    await screen.findByTestId("budget-model-notice", {}, { timeout: 10000 });
    await user.click(screen.getByRole("button", { name: "Got it" }));
    await waitFor(() => expect(screen.queryByTestId("budget-model-notice")).not.toBeInTheDocument());
    expect((await repo.getSettings()).budgetModelNoticeDismissedAt).toBeDefined();
    expect(await repo.getAllCategoryNodes()).toEqual(before);
  });

  it("can open budget management from a zero-budget calendar state", async () => {
    await seedMonthBudget(0);
    const user = userEvent.setup();
    renderCardAndSheet();
    await user.click(screen.getByRole("button", { name: "Set August budget" }));
    await screen.findByTestId("overspend-sheet");
    await openMonthlyEditor(user);
    expect(screen.getByTestId("monthly-budget-input")).toHaveValue("");
  });

  it("resets unsaved edits when opening a different drawer month", async () => {
    const user = userEvent.setup();
    await seedMonthBudget(4000);
    await repo.setMonthlyBudget({ monthYear: "2026-09", totalBudgetCapCents: 9876 });
    useAppStore.getState().openOverspend(MONTH);
    renderCardAndSheet();
    await waitFor(() => expect(screen.getByTestId("monthly-budget-summary")).toHaveTextContent("$40"));
    await openMonthlyEditor(user);
    await user.clear(screen.getByTestId("monthly-budget-input"));
    await user.type(screen.getByTestId("monthly-budget-input"), "999");
    act(() => useAppStore.getState().openOverspend("2026-09"));
    await waitFor(() => expect(screen.getByTestId("monthly-budget-summary")).toHaveTextContent("$98.76"));
    expect(screen.queryByTestId("monthly-budget-input")).not.toBeInTheDocument();
    await openMonthlyEditor(user);
    expect(screen.getByTestId("monthly-budget-input")).toHaveValue("98.76");
    expect((await repo.getBudgetForMonth(MONTH))!.totalBudgetCapCents).toBe(4000);
  });

  it.each([4000, undefined])("waits for a delayed budget read before prefilling cap %s", async (cap) => {
    const user = userEvent.setup();
    if (cap !== undefined) await seedMonthBudget(cap);
    const latest = await repo.getBudgetForMonth(MONTH);
    let release!: (value: typeof latest) => void;
    const pending = new Promise<typeof latest>((resolve) => { release = resolve; });
    const read = vi.spyOn(DexieRepository.prototype, "getBudgetForMonth").mockReturnValueOnce(pending);
    try {
      useAppStore.getState().openOverspend(MONTH);
      renderCardAndSheet();
      await user.click(await screen.findByTestId("monthly-budget-edit", {}, { timeout: 10000 }));
      expect(screen.getByTestId("monthly-budget-edit")).toBeDisabled();
      expect(screen.getByTestId("monthly-budget-edit")).toHaveTextContent("Loading monthly budget");
      expect(screen.queryByTestId("monthly-budget-input")).not.toBeInTheDocument();
      act(() => release(latest));
      const input = await screen.findByTestId("monthly-budget-input", {}, { timeout: 10000 });
      expect(input).toHaveValue(cap === undefined ? "" : "40");
      expect(screen.getByTestId("monthly-budget-edit")).toBeEnabled();
    } finally {
      release(latest);
      read.mockRestore();
    }
  });

  it("shows a failed budget read and allows retry without presenting an empty existing cap", async () => {
    const user = userEvent.setup();
    await seedMonthBudget(4000);
    const read = vi.spyOn(DexieRepository.prototype, "getBudgetForMonth").mockRejectedValueOnce(new Error("read failed"));
    try {
      useAppStore.getState().openOverspend(MONTH);
      renderCardAndSheet();
      await user.click(await screen.findByTestId("monthly-budget-edit", {}, { timeout: 10000 }));
      expect(await screen.findByRole("alert")).toHaveTextContent("Could not load");
      expect(screen.queryByTestId("monthly-budget-input")).not.toBeInTheDocument();
      expect(await openMonthlyEditor(user)).toHaveValue("40");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    } finally {
      read.mockRestore();
    }
  });

  it("keeps a failed monthly edit available for retry", async () => {
    const user = userEvent.setup();
    await seedMonthBudget(4000);
    useAppStore.getState().openOverspend(MONTH);
    renderCardAndSheet();
    await waitFor(() => expect(screen.getByTestId("monthly-budget-summary")).toHaveTextContent("$40"));
    const save = vi.spyOn(DexieRepository.prototype, "setMonthlyBudget").mockRejectedValueOnce(new Error("write failed"));
    try {
      await openMonthlyEditor(user);
      await user.clear(screen.getByTestId("monthly-budget-input"));
      await user.type(screen.getByTestId("monthly-budget-input"), "100");
      await user.click(screen.getByTestId("monthly-budget-save"));
      expect(await screen.findByRole("alert")).toHaveTextContent("Could not save");
      expect(screen.getByTestId("monthly-budget-input")).toHaveValue("100");
      expect((await repo.getBudgetForMonth(MONTH))!.totalBudgetCapCents).toBe(4000);
      await user.click(screen.getByTestId("monthly-budget-save"));
      await waitFor(() => expect(screen.queryByTestId("monthly-budget-input")).not.toBeInTheDocument());
      expect((await repo.getBudgetForMonth(MONTH))!.totalBudgetCapCents).toBe(10000);
    } finally {
      save.mockRestore();
    }
  });
});
