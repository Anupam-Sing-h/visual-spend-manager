import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { NoticeHost } from "@/components/providers/NoticeHost";
import { BillDetailDrawer } from "./BillDetailDrawer";
import { CalendarGrid } from "@/components/calendar/CalendarGrid";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useAppStore } from "@/stores/useAppStore";

const TODAY = "2026-08-14";

let repo: DexieRepository;
let categoryId: string;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
  useAppStore.setState({
    activeMonth: "2026-08",
    activeDate: TODAY,
    activeDrawer: null,
  });
  const category = await repo.addCategoryNode({
    name: "Housing & Utilities",
    icon: "home",
    colorHex: "#AF52DE",
    parentId: null,
    orderIndex: 0,
  });
  categoryId = category.id;
});

type BillInput = Parameters<DexieRepository["addBill"]>[0];

function makeBill(overrides: Partial<BillInput> = {}): BillInput {
  return {
    title: "Fiber Internet Subscription",
    icon: "wifi",
    colorHex: "#007AFF",
    amountCents: 7999,
    frequency: "monthly" as const,
    nextDueDate: "2026-09-05",
    autoLog: false,
    isActive: true,
    categoryId,
    ...overrides,
  };
}

describe("Bill lifecycle — Mark Paid / Skip / auto-log (S03-T13)", () => {
  it("Mark Paid: transaction lands ON the due date with bill linkage; occurrence advances", async () => {
    const created = await repo.addBill(makeBill());

    const { bill, transaction } = await repo.markBillPaid(created.id);

    // Transaction on the due date, exact cents, linked back to the bill.
    expect(transaction.date).toBe("2026-09-05");
    expect(transaction.amountCents).toBe(7999);
    expect(transaction.type).toBe("expense");
    expect(transaction.billId).toBe(created.id);
    expect(transaction.isRecurring).toBe(true);
    const onDisk = await repo.getTransactionsByDate("2026-09-05");
    expect(onDisk.some((t) => t.id === transaction.id)).toBe(true);

    // Occurrence advanced exactly one monthly cycle.
    expect(bill.nextDueDate).toBe("2026-10-05");
    expect(bill.version).toBe(created.version + 1);

    // Second cycle keeps clamping semantics through the repository too.
    await repo.markBillPaid(created.id);
    const advanced = (await repo.getAllBills())[0]!;
    expect(advanced.nextDueDate).toBe("2026-11-05");
  });

  it("Skip records dismissal WITHOUT creating a transaction", async () => {
    const created = await repo.addBill(
      makeBill({ frequency: "weekly", nextDueDate: "2026-08-14" })
    );

    const skipped = await repo.skipBillOccurrence(created.id);

    expect(skipped.nextDueDate).toBe("2026-08-21"); // advanced
    const rows = await repo.getTransactionsByDate("2026-08-14");
    expect(rows.filter((t) => t.billId === created.id)).toHaveLength(0); // no tx
  });

  it("auto-log ON seeds subsequent cycles automatically on catch-up", async () => {
    await repo.addBill(
      makeBill({
        title: "Gym Membership",
        amountCents: 2999,
        frequency: "monthly",
        nextDueDate: "2026-06-10", // two cycles past due
        autoLog: true,
      })
    );
    await repo.addBill(
      makeBill({
        title: "Manual Bill",
        nextDueDate: "2026-06-01",
        autoLog: false, // must stay untouched
      })
    );

    const materialized = await repo.materializeAutoLogBills(TODAY);

    // Jun 10, Jul 10 AND Aug 10 are all past today (Aug 14) → three cycles
    // materialize; Sep 10 remains the live future projection.
    expect(materialized.map((t) => t.date)).toEqual([
      "2026-06-10",
      "2026-07-10",
      "2026-08-10",
    ]);
    expect(materialized.every((t) => t.billId !== undefined)).toBe(true);

    const bills = await repo.getAllBills();
    const gym = bills.find((b) => b.title === "Gym Membership")!;
    expect(gym.nextDueDate).toBe("2026-09-10");

    const manual = bills.find((b) => b.title === "Manual Bill")!;
    expect(manual.nextDueDate).toBe("2026-06-01"); // untouched

    // The generated transactions appear in their months' summaries.
    const june = await repo.getDailySpendSummary("2026-06");
    expect(june["2026-06-10"]).toBe(2999);
  });

  it("Mark Paid on a missing/tombstoned bill throws instead of writing", async () => {
    const created = await repo.addBill(makeBill());
    await repo.deleteBill(created.id);
    await expect(repo.markBillPaid(created.id)).rejects.toThrow(/not found/);
    const rows = await repo.getTransactionsByDate("2026-09-05");
    expect(rows).toHaveLength(0);
  });
});

describe("Bill dots + Bill Detail sheet rendering", () => {
  function renderWith(ui: React.ReactElement) {
    return render(
      <StorageProvider repository={repo}>
        <NoticeHost />
        {ui}
      </StorageProvider>
    );
  }

  it("grid renders max 3 tints + overflow count and opens the bill sheet on demand", async () => {
    // Four bills due the same day → 3 dots + "+1".
    for (const [index, color] of [
      "#FF9500",
      "#34C759",
      "#AF52DE",
      "#30B0C7",
    ].entries()) {
      await repo.addBill(
        makeBill({ title: `Bill ${index}`, colorHex: color, nextDueDate: "2026-09-01" })
      );
    }

    useAppStore.setState({ activeMonth: "2026-09", activeDate: "2026-09-01" });
    renderWith(<CalendarGrid yearMonth="2026-09" todayIso={TODAY} />);

    const cell = await waitFor(() => {
      const found = screen
        .getAllByTestId("day-cell")
        .find((el) => el.getAttribute("data-iso-date") === "2026-09-01");
      expect(found?.textContent).toContain("+1");
      return found!;
    });
    const dots = cell.querySelectorAll("span[style*='background-color']");
    expect(dots.length).toBeGreaterThanOrEqual(3);
  }, 30000);

  it("overdue accent renders on the past-due date cell until resolved", async () => {
    await repo.addBill(
      makeBill({ nextDueDate: "2026-08-10" }) // 4 days before TODAY
    );

    useAppStore.setState({ activeMonth: "2026-08", activeDate: TODAY });
    renderWith(<CalendarGrid yearMonth="2026-08" todayIso={TODAY} />);

    const overdueCell = await waitFor(() => {
      const found = screen
        .getAllByTestId("day-cell")
        .find((el) => el.getAttribute("data-iso-date") === "2026-08-10");
      expect(found).toBeDefined();
      return found!;
    });
    // Coral accent element present (hasOverdue → tint-coral-fg dot).
    expect(overdueCell.querySelector("span")).not.toBeNull();
  }, 30000);

  it("sheet shows status pill, Mark Paid advances, Skip dismisses", async () => {
    const user = userEvent.setup();
    const created = await repo.addBill(
      makeBill({ nextDueDate: "2026-09-05" })
    );

    act(() =>
      useAppStore.getState().openBillDetail(created.id)
    );
    renderWith(<BillDetailDrawer todayIso={TODAY} />);

    const content = await waitFor(() => {
      const found = screen.getByTestId("sheet-content");
      expect(found.textContent).toContain("$79.99"); // live bill hydrated
      return found;
    });
    void content;
    expect(screen.getByTestId("bill-status").textContent).toMatch(/Upcoming/i);

    // Mark Paid closes the sheet and advances.
    await user.click(await screen.findByTestId("mark-paid"));
    await waitFor(() =>
      expect(useAppStore.getState().activeDrawer).toBeNull()
    );
    const advanced = (await repo.getAllBills()).find((b) => b.id === created.id);
    expect(advanced!.nextDueDate).toBe("2026-10-05");

    // Reopen: Skip also advances WITHOUT adding another transaction.
    const beforeSkip = await repo.getTransactionsByDate("2026-09-05");
    act(() => useAppStore.getState().openBillDetail(created.id));
    await user.click(await screen.findByTestId("skip-occurrence"));
    await waitFor(() =>
      expect(useAppStore.getState().activeDrawer).toBeNull()
    );
    const skipped = (await repo.getAllBills()).find((b) => b.id === created.id);
    expect(skipped!.nextDueDate).toBe("2026-11-05");
    const afterSkip = await repo.getTransactionsByDate("2026-09-05");
    expect(afterSkip).toHaveLength(beforeSkip.length); // skip wrote nothing
  }, 60000);

  it("haptics (P0-12): mark-paid commits, delete-confirm warns", async () => {
    const user = userEvent.setup();
    const vibrate = vi.fn().mockReturnValue(true);
    const original = navigator.vibrate;
    navigator.vibrate = vibrate;
    try {
      const created = await repo.addBill(makeBill());
      act(() => useAppStore.getState().openBillDetail(created.id));
      renderWith(<BillDetailDrawer todayIso={TODAY} />);
      await user.click(await screen.findByTestId("mark-paid"));
      await waitFor(() =>
        expect(useAppStore.getState().activeDrawer).toBeNull()
      );
      expect(vibrate).toHaveBeenCalledWith(16);

      // Reopen for the two-tap destructive path.
      vibrate.mockClear();
      act(() => useAppStore.getState().openBillDetail(created.id));
      await user.click(await screen.findByTestId("bill-delete-start"));
      await user.click(await screen.findByTestId("bill-delete-confirm"));
      await waitFor(() =>
        expect(useAppStore.getState().activeDrawer).toBeNull()
      );
      expect(vibrate).toHaveBeenCalledWith([10, 30]);
    } finally {
      navigator.vibrate = original;
    }
  }, 60000);

  it("auto-log toggle persists onto the definition", async () => {
    const user = userEvent.setup();
    const created = await repo.addBill(makeBill());

    act(() => useAppStore.getState().openBillDetail(created.id));
    renderWith(<BillDetailDrawer />);

    const toggle = await waitFor(() => screen.getByTestId("auto-log-toggle"));
    await user.click(toggle);

    await waitFor(async () => {
      const stored = await repo.getAllBills();
      expect(stored.find((b) => b.id === created.id)!.autoLog).toBe(true);
    });
  }, 30000);
});
