import { render, screen, waitFor } from "@testing-library/react";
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
        await screen.findByText("Back on track — nothing is over budget.")
      ).toBeInTheDocument();
    } finally {
      navigator.vibrate = original;
    }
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
      await screen.findByText("Back on track — nothing is over budget.")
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
});
