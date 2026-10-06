import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { WipeAllConfirmModal } from "./WipeAllConfirmModal";
import { StorageProvider } from "@/components/providers/StorageProvider";
import { resetDatabaseForTests, getDatabase } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";

describe("Wipe-All Danger Zone (S06-T07 · PRD FR-VLT-04)", () => {
  beforeEach(async () => {
    await resetDatabaseForTests();
  });

  it("keeps erase button disabled unless typed input exactly matches DELETE", () => {
    const handleSuccess = vi.fn();
    const handleClose = vi.fn();

    render(
      <StorageProvider>
        <WipeAllConfirmModal
          isOpen={true}
          onClose={handleClose}
          onSuccess={handleSuccess}
        />
      </StorageProvider>
    );

    const input = screen.getByTestId("wipe-confirm-input");
    const submitBtn = screen.getByTestId("wipe-confirm-submit");

    expect(submitBtn).toBeDisabled();

    // Partial / lowercase / leading space
    fireEvent.change(input, { target: { value: "delete" } });
    expect(submitBtn).toBeDisabled();

    fireEvent.change(input, { target: { value: "DELETE " } });
    expect(submitBtn).toBeDisabled();

    fireEvent.change(input, { target: { value: "DELET" } });
    expect(submitBtn).toBeDisabled();

    // Exact match
    fireEvent.change(input, { target: { value: "DELETE" } });
    expect(submitBtn).not.toBeDisabled();
  });

  it("purges all IndexedDB stores and resets defaults on wipe confirmation", async () => {
    const repo = new DexieRepository();
    // Seed records
    const cat = await repo.addCategoryNode({
      name: "Groceries",
      icon: "shopping-bag",
      colorHex: "#10b981",
      parentId: null,
      orderIndex: 0,
    });
    await repo.addTransaction({
      amountCents: 5000,
      type: "expense",
      date: "2026-08-20",
      categoryId: cat.id,
      isRecurring: false,
    });
    await repo.updateSettings({ currencyCode: "INR", theme: "oled-black" });

    const handleSuccess = vi.fn();
    const handleClose = vi.fn();

    render(
      <StorageProvider>
        <WipeAllConfirmModal
          isOpen={true}
          onClose={handleClose}
          onSuccess={handleSuccess}
        />
      </StorageProvider>
    );

    const input = screen.getByTestId("wipe-confirm-input");
    const submitBtn = screen.getByTestId("wipe-confirm-submit");

    fireEvent.change(input, { target: { value: "DELETE" } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(handleSuccess).toHaveBeenCalled();
    });

    const db = getDatabase();
    const txCount = await db.transactions.count();
    const catCount = await db.categories.count();
    const budgetCount = await db.budgets.count();
    const receiptCount = await db.receiptBlobs.count();
    const billsCount = await db.bills.count();

    expect(txCount).toBe(0);
    expect(catCount).toBe(0);
    expect(budgetCount).toBe(0);
    expect(receiptCount).toBe(0);
    expect(billsCount).toBe(0);

    // Settings re-seeds default row on next access
    const nextSettings = await repo.getSettings();
    expect(nextSettings.currencyCode).toBe("INR");
    expect(nextSettings.theme).toBe("frost-light");
  });

  it("haptics (P0-12): wipe-confirm warns", async () => {
    const vibrate = vi.fn().mockReturnValue(true);
    const original = navigator.vibrate;
    navigator.vibrate = vibrate;
    try {
      render(
        <StorageProvider>
          <WipeAllConfirmModal
            isOpen={true}
            onClose={vi.fn()}
            onSuccess={vi.fn()}
          />
        </StorageProvider>
      );
      fireEvent.change(screen.getByTestId("wipe-confirm-input"), {
        target: { value: "DELETE" },
      });
      fireEvent.click(screen.getByTestId("wipe-confirm-submit"));
      await waitFor(() => {
        expect(vibrate).toHaveBeenCalledWith([10, 30]);
      });
    } finally {
      navigator.vibrate = original;
    }
  });
});
