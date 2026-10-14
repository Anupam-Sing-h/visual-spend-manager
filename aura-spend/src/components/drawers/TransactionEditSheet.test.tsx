import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { toast, Toaster } from "sonner";
import { TransactionEditSheet } from "./TransactionEditSheet";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import { useAppStore } from "@/stores/useAppStore";

const TODAY = "2026-08-14";

let repo: DexieRepository;
let txId: string;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
  const category = await repo.addCategoryNode({
    name: "Cafes & Coffee",
    icon: "coffee",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 0,
  });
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
  // Sonner keeps toasts in a MODULE-LEVEL store — clear between tests so
  // undo buttons from prior suites never leak into queries.
  toast.dismiss();
});

function openEditor(id: string, origin: "ledger" | "day" = "ledger") {
  act(() => useAppStore.getState().openTransactionEditor(id, origin));
}

function renderSheet() {
  return render(
    <StorageProvider repository={repo}>
      <Toaster />
      <TransactionEditSheet />
    </StorageProvider>
  );
}

describe("TransactionEditSheet — edit / delete with undo (S03-T11)", () => {
  it("edit round-trip: changed fields persist, untouched fields survive", async () => {
    const user = userEvent.setup();
    openEditor(txId);
    renderSheet();

    await waitFor(() => expect(screen.getByTestId("edit-save")).toBeInTheDocument());

    // Change amount 650 -> 700. Hydrated display reads "6.50": four
    // backspaces bottom it out at "0", then fresh digits build "700".
    await user.click(screen.getByTestId("key-backspace"));
    await user.click(screen.getByTestId("key-backspace"));
    await user.click(screen.getByTestId("key-backspace"));
    await user.click(screen.getByTestId("key-backspace"));
    await user.click(screen.getByTestId("key-7"));
    await user.click(screen.getByTestId("key-0"));
    await user.click(screen.getByTestId("key-0"));
    expect(screen.getByTestId("edit-amount-display")).toHaveTextContent(
      "New total: 700"
    );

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
    } finally {
      navigator.vibrate = original;
    }
  }, 60000);

  it("haptics (ledger-only gate): day-surface saves stay silent", async () => {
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

    // Let Sonner's 5 s window lapse naturally.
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
