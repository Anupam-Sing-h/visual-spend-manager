import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { toast } from "@/lib/toast";
import { NoticeHost } from "@/components/providers/NoticeHost";
import { TransactionEditSheet } from "./TransactionEditSheet";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useAppStore } from "@/stores/useAppStore";
import * as live from "@/services/storage/live";

const TODAY = "2026-08-14";

let repo: DexieRepository;
let txId: string;
let categoryId: string;

beforeEach(async () => {
  vi.restoreAllMocks();
  await resetDatabaseForTests();
  repo = new DexieRepository();
  await repo.updateSettings({ currencyConfirmedAt: "2026-08-01T00:00:00.000Z" });
  const category = await repo.addCategoryNode({
    name: "Cafes & Coffee",
    icon: "coffee",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 0,
  });
  categoryId = category.id;
  const saved = await repo.addTransaction({
    amountCents: 650,
    type: "expense",
    date: TODAY,
    time: "08:15",
    note: "Blue Bottle pour-over",
    tags: ["morning"],
    categoryId: category.id,
    isRecurring: false,
  });
  txId = saved.id;
});

afterEach(() => {
  vi.restoreAllMocks();
  // Notice store is module-level — clear between tests so undo buttons from
  // prior suites never leak into queries.
  toast.dismiss();
});

function openEditor(id: string, origin: "ledger" | "day" = "ledger") {
  act(() => useAppStore.getState().openTransactionEditor(id, origin));
}

function renderSheet() {
  return render(
    <StorageProvider repository={repo}>
      <NoticeHost />
      <TransactionEditSheet />
    </StorageProvider>
  );
}

describe("TransactionEditSheet — edit / delete with undo (S03-T11)", () => {
  it("edit round-trip: changed fields persist, untouched fields survive", async () => {
    const success = vi.spyOn(toast, "success");
    const user = userEvent.setup();
    openEditor(txId);
    renderSheet();

    await waitFor(() => expect(screen.getByTestId("edit-save")).toBeInTheDocument());
    expect(screen.getByTestId("edit-keypad")).toHaveAttribute("hidden");
    await user.click(screen.getByTestId("edit-amount-display"));
    expect(screen.getByTestId("edit-keypad")).not.toHaveAttribute("hidden");

    // Change amount 650 -> 700. Hydrated display reads "6.50": four
    // backspaces bottom it out at "0", then fresh digits build "700".
    await user.click(screen.getByTestId("key-backspace"));
    await user.click(screen.getByTestId("key-backspace"));
    await user.click(screen.getByTestId("key-backspace"));
    await user.click(screen.getByTestId("key-backspace"));
    await user.click(screen.getByTestId("key-7"));
    await user.click(screen.getByTestId("key-0"));
    await user.click(screen.getByTestId("key-0"));
    expect(screen.getByTestId("edit-amount-display")).toHaveTextContent("700");

    await user.click(screen.getByTestId("edit-details-toggle"));
    const note = screen.getByTestId("details-note") as HTMLTextAreaElement;
    await user.clear(note);
    await user.keyboard("Blue Bottle large");

    await user.click(screen.getByTestId("edit-save"));

    await waitFor(() =>
      expect(useAppStore.getState().activeDrawer).toBeNull()
    );
    const rows = await repo.getTransactionsByDate(TODAY);
    const edited = rows[0]!;
    expect(edited.amountCents).toBe(70000);
    expect(edited.note).toBe("Blue Bottle large");
    // Untouched fields preserved:
    expect(edited.tags).toEqual(["morning"]);
    expect(edited.time).toBe("08:15");
    expect(edited.type).toBe("expense");
    expect(edited.createdAt).toBeDefined();
    await waitFor(() => expect(success).toHaveBeenCalledWith("Changes saved", { description: undefined }), { timeout: 10000 });
  }, 60000);

  it("details are collapsed by default; amount, category, date and save stay visible", async () => {
    const user = userEvent.setup();
    openEditor(txId);
    renderSheet();

    await waitFor(() => expect(screen.getByTestId("edit-save")).toBeInTheDocument());
    const toggle = screen.getByTestId("edit-details-toggle");
    const panel = screen.getByTestId("edit-details-panel");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "edit-details-panel");
    expect(toggle.className).toContain("min-h-11");
    expect(panel).toHaveAttribute("hidden");
    expect(screen.getByTestId("edit-keypad")).toHaveAttribute("hidden");

    await waitFor(() =>
      expect(screen.getByTestId("edit-amount-display")).toHaveTextContent(
        "6.50"
      )
    );
    await waitFor(() =>
      expect(screen.getByTestId("edit-category")).toHaveTextContent(
        "Cafes & Coffee"
      )
    );
    expect(screen.getByTestId("details-date")).toHaveValue(TODAY);
    expect(screen.getByTestId("edit-save")).toBeInTheDocument();

    // Committed detail values survive a collapse/reopen round-trip.
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(panel).not.toHaveAttribute("hidden");
    const note = screen.getByTestId("details-note");
    expect(note).toHaveValue("Blue Bottle pour-over");
    await user.clear(note);
    await user.type(note, "Draft note");
    await user.click(toggle);
    expect(panel).toHaveAttribute("hidden");
    await user.click(toggle);
    expect(screen.getByTestId("details-note")).toHaveValue("Draft note");
  }, 60000);

  it("amount-only save while collapsed preserves hidden detail fields", async () => {
    const success = vi.spyOn(toast, "success");
    const user = userEvent.setup();
    await repo.updateTransaction(txId, {
      isRecurring: true,
      recurringFrequency: "monthly",
    });
    const before = await repo.getTransactionById(txId);
    openEditor(txId);
    renderSheet();

    await waitFor(() => expect(screen.getByTestId("edit-save")).toBeInTheDocument());
    expect(screen.getByTestId("edit-details-panel")).toHaveAttribute("hidden");
    await waitFor(() =>
      expect(screen.getByTestId("edit-amount-display")).toHaveTextContent(
        "6.50"
      )
    );
    await user.click(screen.getByTestId("edit-amount-display"));

    // Change amount 650 -> 700 without opening the optional details.
    for (let i = 0; i < 4; i++) {
      await user.click(screen.getByTestId("key-backspace"));
    }
    await user.click(screen.getByTestId("key-7"));
    await user.click(screen.getByTestId("key-0"));
    await user.click(screen.getByTestId("key-0"));
    await user.click(screen.getByTestId("edit-save"));

    await waitFor(() =>
      expect(useAppStore.getState().activeDrawer).toBeNull()
    );
    const edited = await repo.getTransactionById(txId);
    expect(edited!.amountCents).toBe(70000);
    expect(edited!.note).toBe("Blue Bottle pour-over");
    expect(edited!.tags).toEqual(["morning"]);
    expect(edited!.date).toBe(TODAY);
    expect(edited!.categoryId).toBe(before!.categoryId);
    expect(edited!.time).toBe("08:15");
    expect(edited!.type).toBe("expense");
    expect(edited!.isRecurring).toBe(true);
    expect(edited!.recurringFrequency).toBe("monthly");
    await waitFor(() => expect(success).toHaveBeenCalledWith("Changes saved", { description: undefined }), { timeout: 10000 });
  }, 60000);

  it("hidden detail constraints still block save", async () => {
    const user = userEvent.setup();
    openEditor(txId);
    renderSheet();

    await waitFor(() => expect(screen.getByTestId("edit-save")).toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByTestId("edit-amount-display")).toHaveTextContent(
        "6.50"
      )
    );
    await user.click(screen.getByTestId("edit-details-toggle"));
    fireEvent.change(screen.getByTestId("details-note"), {
      target: { value: "x".repeat(501) },
    });
    await user.click(screen.getByTestId("edit-details-toggle"));
    expect(screen.getByTestId("edit-details-panel")).toHaveAttribute("hidden");
    expect(screen.getByTestId("edit-save")).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /open the details panel to fix them/i
    );
  }, 60000);

  it("falls back to Uncategorized when the category is missing", async () => {
    await repo.updateTransaction(txId, {
      categoryId: "00000000-0000-4000-8000-000000000000",
    });
    openEditor(txId);
    renderSheet();

    await waitFor(() =>
      expect(screen.getByTestId("edit-category")).toHaveTextContent(
        "Uncategorized"
      )
    );
  }, 60000);

  it("shows the current category as parent › leaf", async () => {
    const parent = await repo.addCategoryNode({
      name: "Food & Dining",
      icon: "utensils",
      colorHex: "#FF9500",
      parentId: null,
      orderIndex: 1,
    });
    const child = await repo.addCategoryNode({
      name: "Coffee",
      icon: "coffee",
      colorHex: "#FF9500",
      parentId: parent.id,
      orderIndex: 0,
    });
    await repo.updateTransaction(txId, { categoryId: child.id });

    openEditor(txId);
    renderSheet();
    await waitFor(() =>
      expect(screen.getByTestId("edit-category")).toHaveTextContent(
        "Food & Dining › Coffee"
      )
    );
  }, 60000);

  it("opens the category picker and saves a new category", async () => {
    const success = vi.spyOn(toast, "success");
    const user = userEvent.setup();
    const groceries = await repo.addCategoryNode({
      name: "Groceries",
      icon: "tag",
      colorHex: "#34C759",
      parentId: null,
      orderIndex: 1,
    });

    openEditor(txId);
    renderSheet();
    await waitFor(() =>
      expect(screen.getByTestId("edit-category")).toHaveTextContent(
        "Cafes & Coffee"
      )
    );
    expect(screen.getByTestId("edit-keypad")).toHaveAttribute("hidden");
    expect(screen.getByTestId("edit-details-panel")).toHaveAttribute("hidden");

    await user.click(screen.getByTestId("edit-category"));
    expect(screen.getByTestId("edit-category")).toHaveAttribute(
      "aria-expanded",
      "true"
    );
    const picker = screen.getByTestId("edit-category-picker");
    expect(picker).toBeInTheDocument();

    const option = await waitFor(() => {
      const chips = screen.getAllByTestId("leaf-chip");
      const match = chips.find(
        (chip) => chip.getAttribute("data-category-id") === groceries.id
      );
      expect(match).toBeDefined();
      return match!;
    });
    await user.click(option);

    await waitFor(() =>
      expect(screen.getByTestId("edit-category")).toHaveTextContent("Groceries")
    );
    expect(screen.queryByTestId("edit-category-picker")).not.toBeInTheDocument();

    await user.click(screen.getByTestId("edit-save"));
    await waitFor(() =>
      expect(useAppStore.getState().activeDrawer).toBeNull()
    );

    const edited = await repo.getTransactionById(txId);
    expect(edited!.categoryId).toBe(groceries.id);
    expect(edited!.amountCents).toBe(650);
    expect(edited!.note).toBe("Blue Bottle pour-over");
    await waitFor(() => expect(success).toHaveBeenCalledWith("Changes saved", { description: undefined }), { timeout: 10000 });
  }, 60000);

  it("delete → instant tombstone + undo toast; undo restores field-intact", async () => {
    const user = userEvent.setup();
    openEditor(txId);
    renderSheet();

    await waitFor(() => expect(screen.getByTestId("delete-start")).toBeInTheDocument());

    // Two-tap destructive path (never one-tap).
    await user.click(screen.getByTestId("delete-start"));
    await user.click(screen.getByTestId("delete-confirm-yes"));

    // Sheet closes; row vanishes from live queries immediately.
    await waitFor(() =>
      expect(useAppStore.getState().activeDrawer).toBeNull()
    );
    await waitFor(async () => {
      const rows = await repo.getTransactionsByDate(TODAY);
      expect(rows).toHaveLength(0);
    });

    // Undo within the window.
    const undo = await screen.findByRole("button", { name: "Undo" });
    await user.click(undo);

    const restored = await repo.getTransactionById(txId);
    await waitFor(async () => {
      const rows = await repo.getTransactionsByDate(TODAY);
      expect(rows).toHaveLength(1);
    });
    expect(restored!.isDeleted).toBe(false);
    expect(restored!.note).toBe("Blue Bottle pour-over");
    expect(restored!.tags).toEqual(["morning"]);
    expect(restored!.amountCents).toBe(650);
  }, 60000);

  it("haptics (P0-12): two-tap delete-confirm warns", async () => {
    const user = userEvent.setup();
    const vibrate = vi.fn().mockReturnValue(true);
    const original = navigator.vibrate;
    navigator.vibrate = vibrate;
    try {
      openEditor(txId);
      renderSheet();
      await waitFor(() => expect(screen.getByTestId("delete-start")).toBeInTheDocument());
      await user.click(screen.getByTestId("delete-start"));
      await user.click(screen.getByTestId("delete-confirm-yes"));
      await waitFor(() =>
        expect(useAppStore.getState().activeDrawer).toBeNull()
      );
      expect(vibrate).toHaveBeenCalledWith([10, 30]);
    } finally {
      navigator.vibrate = original;
    }
  }, 60000);

  it("haptics (P2-10 follow-up): save commits", async () => {
    const success = vi.spyOn(toast, "success");
    const user = userEvent.setup();
    const vibrate = vi.fn().mockReturnValue(true);
    const original = navigator.vibrate;
    navigator.vibrate = vibrate;
    try {
      openEditor(txId);
      renderSheet();
      await waitFor(() => expect(screen.getByTestId("edit-save")).toBeInTheDocument());
      await user.click(screen.getByTestId("edit-save"));
      await waitFor(() =>
        expect(useAppStore.getState().activeDrawer).toBeNull()
      );
      // The save awaits the Dexie write before firing: poll for the commit
      // instead of asserting synchronously (an eager assert races the save
      // and the late fire would hit the finally-restored navigator).
      await waitFor(() => expect(vibrate).toHaveBeenCalledWith(16));
      await waitFor(() => expect(success).toHaveBeenCalledWith("Changes saved", { description: undefined }), { timeout: 10000 });
    } finally {
      navigator.vibrate = original;
    }
  }, 60000);

  it("haptics (ledger-only gate): day-surface saves stay silent", async () => {
    const success = vi.spyOn(toast, "success");
    const user = userEvent.setup();
    const vibrate = vi.fn().mockReturnValue(true);
    const original = navigator.vibrate;
    navigator.vibrate = vibrate;
    try {
      openEditor(txId, "day");
      renderSheet();
      await waitFor(() => expect(screen.getByTestId("edit-save")).toBeInTheDocument());
      await user.click(screen.getByTestId("edit-save"));
      await waitFor(() =>
        expect(useAppStore.getState().activeDrawer).toBeNull()
      );
      // Give the async save every chance to fire, then assert silence.
      await waitFor(async () => {
        const rows = await repo.getTransactionsByDate(TODAY);
        expect(rows).toHaveLength(1);
      });
      expect(vibrate).not.toHaveBeenCalled();
      await waitFor(() => expect(success).toHaveBeenCalledWith("Changes saved", { description: undefined }), { timeout: 10000 });
    } finally {
      navigator.vibrate = original;
    }
  }, 60000);

  it("expiry (no undo click) leaves the tombstone in place", async () => {
    const user = userEvent.setup();
    openEditor(txId);
    renderSheet();

    await waitFor(() => expect(screen.getByTestId("delete-start")).toBeInTheDocument());
    await user.click(screen.getByTestId("delete-start"));
    await user.click(screen.getByTestId("delete-confirm-yes"));
    await waitFor(() =>
      expect(screen.getByText(/Expense deleted/i)).toBeInTheDocument()
    );

    // Let the notice's 5 s window lapse naturally.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5200));
    });

    const row = await repo.getTransactionById(txId);
    expect(row!.isDeleted).toBe(true);
    const live = await repo.getTransactionsByDate(TODAY);
    expect(live).toHaveLength(0); // heatmap/reports exclude it
  }, 30000);

  it("rapid delete+edit race: last intent wins (undo restores delete-moment state)", async () => {
    const user = userEvent.setup();
    openEditor(txId);
    renderSheet();

    await waitFor(() => expect(screen.getByTestId("delete-start")).toBeInTheDocument());
    await user.click(screen.getByTestId("delete-start"));
    await user.click(screen.getByTestId("delete-confirm-yes"));

    const undo = await screen.findByRole("button", { name: "Undo" });

    // A hostile edit lands between delete and undo.
    await repo.updateTransaction(txId, { note: "post-delete edit" });

    await user.click(undo);

    const row = await repo.getTransactionById(txId);
    // Documented rule: undo restores the DELETE-MOMENT snapshot verbatim,
    // deliberately discarding interim edits (user's final intent = delete-
    // time content).
    expect(row!.note).toBe("Blue Bottle pour-over");
    expect(row!.isDeleted).toBe(false);
  }, 60000);

  it("missing transaction renders the calm not-found state", async () => {
    openEditor("00000000-0000-4000-8000-000000000000");
    renderSheet();
    // Live lookup resolves asynchronously: undefined → null (not found).
    expect(
      await screen.findByText(/no longer exists/i)
    ).toBeInTheDocument();
  });
});

describe("TransactionEditSheet — saved overspend notice (#21)", () => {
  async function openCappedEditor(currentCents: number) {
    await repo.updateCategoryNode(categoryId, { monthlyBudgetCapCents: 40_000 });
    await repo.addTransaction({ amountCents: currentCents, type: "expense", date: TODAY, categoryId, isRecurring: false });
    const user = userEvent.setup();
    openEditor(txId);
    renderSheet();
    await waitFor(() => expect(screen.getByTestId("edit-amount-display")).toHaveTextContent("6.50"));
    return user;
  }

  async function typeAmount(user: ReturnType<typeof userEvent.setup>, digits: readonly string[]) {
    await user.click(screen.getByTestId("edit-amount-display"));
    for (let index = 0; index < 4; index++) await user.click(screen.getByTestId("key-backspace"));
    for (const digit of digits) await user.click(screen.getByTestId(`key-${digit}`));
  }

  it("saves a crossing edit once and includes the category notice in Changes saved", async () => {
    const success = vi.spyOn(toast, "success");
    const user = await openCappedEditor(39_000);
    await typeAmount(user, ["2", "0"]);
    await user.click(screen.getByTestId("edit-save"));
    await waitFor(() => expect(useAppStore.getState().activeDrawer).toBeNull());
    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(success).toHaveBeenCalledWith("Changes saved", expect.objectContaining({
      description: expect.stringMatching(/Cafes & Coffee.*10\.00.*category target/),
    }));
    expect(screen.queryByTestId("overspend-confirm")).not.toBeInTheDocument();
    expect((await repo.getTransactionById(txId))!.amountCents).toBe(2_000);
    expect(await repo.getTransactionsByDate(TODAY)).toHaveLength(2);
  }, 60000);

  it("subtracts the original row so an unchanged boundary is quiet", async () => {
    const success = vi.spyOn(toast, "success");
    const user = await openCappedEditor(38_350);
    await typeAmount(user, ["1", "2"]);
    await user.click(screen.getByTestId("edit-save"));
    await waitFor(() => expect(useAppStore.getState().activeDrawer).toBeNull());
    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(success.mock.calls[0][1]?.description).toBeUndefined();
    expect((await repo.getTransactionById(txId))!.amountCents).toBe(1_200);
  }, 60000);

  it("saves to the edited date and informs about that month's budget", async () => {
    const success = vi.spyOn(toast, "success");
    vi.spyOn(live, "useLiveSettings").mockReturnValue(undefined);
    await repo.setMonthlyBudget({ monthYear: "2026-07", totalBudgetCapCents: 500 });
    const user = userEvent.setup();
    openEditor(txId);
    renderSheet();
    await screen.findByTestId("edit-save");
    await waitFor(() => expect(screen.getByTestId("edit-amount-display")).toHaveTextContent("$6.50"));
    fireEvent.change(screen.getByTestId("details-date"), { target: { value: "2026-07-10" } });
    await user.click(screen.getByTestId("edit-save"));
    await waitFor(() => expect(useAppStore.getState().activeDrawer).toBeNull());
    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(await repo.getTransactionById(txId)).toMatchObject({ amountCents: 650, date: "2026-07-10" });
    expect(success).toHaveBeenCalledWith("Changes saved", expect.objectContaining({
      description: expect.stringMatching(/July.*1\.50.*over budget/),
    }));
  }, 60000);

  it("keeps income edits quiet", async () => {
    const success = vi.spyOn(toast, "success");
    await repo.setMonthlyBudget({ monthYear: "2026-08", totalBudgetCapCents: 500 });
    const income = await repo.addTransaction({ amountCents: 60_000, type: "income", date: TODAY, categoryId, isRecurring: false });
    const user = userEvent.setup();
    openEditor(income.id);
    renderSheet();
    await screen.findByTestId("edit-save");
    await user.click(screen.getByTestId("edit-save"));
    await waitFor(() => expect(useAppStore.getState().activeDrawer).toBeNull());
    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(success.mock.calls[0][1]?.description).toBeUndefined();
    expect(await repo.getTransactionById(income.id)).toMatchObject({ amountCents: 60_000, type: "income" });
  }, 60000);

  it("does not turn a diagnostic error into a failed edit", async () => {
    const success = vi.spyOn(toast, "success");
    const error = vi.spyOn(toast, "error");
    const user = await openCappedEditor(39_000);
    await typeAmount(user, ["2", "0"]);
    vi.spyOn(DexieRepository.prototype, "getTransactionsByMonth").mockRejectedValue(new Error("Diagnostic unavailable"));
    await user.click(screen.getByTestId("edit-save"));
    await waitFor(() => expect(useAppStore.getState().activeDrawer).toBeNull());
    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(success.mock.calls[0][1]?.description).toBeUndefined();
    expect(error).not.toHaveBeenCalled();
    expect((await repo.getTransactionById(txId))!.amountCents).toBe(2_000);
  }, 60000);

  it("closes before a delayed diagnostic and leaves a different editor session open", async () => {
    const success = vi.spyOn(toast, "success");
    const user = await openCappedEditor(39_000);
    const second = await repo.addTransaction({ amountCents: 300, type: "expense", date: TODAY, categoryId, isRecurring: false });
    await typeAmount(user, ["2", "0"]);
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
    await user.click(screen.getByTestId("edit-save"));
    await waitFor(() => expect(started).toBe(true));
    expect(useAppStore.getState().activeDrawer).toBeNull();
    expect((await repo.getTransactionById(txId))!.amountCents).toBe(2_000);
    openEditor(second.id);
    const newSession = useAppStore.getState().activeDrawer;
    await waitFor(() => expect(screen.getByTestId("edit-amount-display")).toHaveTextContent("3"));
    await act(async () => { release(); });
    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(useAppStore.getState().activeDrawer).toBe(newSession);
    expect(screen.queryByTestId("overspend-confirm")).not.toBeInTheDocument();
    expect(screen.getByTestId("edit-save")).toBeEnabled();
    expect((await repo.getTransactionById(second.id))!.amountCents).toBe(300);
  }, 60000);
});
