import { describe, expect, it, vi } from "vitest";
import type { IExpenseRepository } from "@/services/storage/IExpenseRepository";
import type { Transaction } from "@/types/models";
import { announceSavedWithUndo, savedToastMessage } from "./saveWithUndo";

describe("savedToastMessage (P0-03)", () => {
  it("names the day, or says Today", () => {
    expect(savedToastMessage("₹450.00", "Restaurants", "2026-09-15", "2026-09-30")).toBe(
      "₹450.00 · Restaurants · Tue, Sep 15"
    );
    expect(savedToastMessage("₹450.00", "Restaurants", "2026-09-30", "2026-09-30")).toBe(
      "₹450.00 · Restaurants · Today"
    );
  });

  it("omits an unknown category instead of printing 'undefined'", () => {
    expect(savedToastMessage("$4.50", undefined, "2026-09-30", "2026-09-30")).toBe(
      "$4.50 · Today"
    );
  });
});

describe("announceSavedWithUndo (P0-03)", () => {
  it("Undo soft-deletes the saved row exactly once", () => {
    const deleteTransaction = vi.fn().mockResolvedValue(undefined);
    const repo = { deleteTransaction } as unknown as IExpenseRepository;
    let action: { label: string; onClick: () => void } | undefined;
    let duration: number | undefined;
    announceSavedWithUndo(repo, { id: "tx-9" } as Transaction, "msg", {
      toast: (_m, options) => {
        action = options?.action;
        duration = options?.duration;
      },
    });

    expect(duration).toBe(5000);
    expect(action?.label).toBe("Undo");
    action!.onClick();
    action!.onClick();
    expect(deleteTransaction).toHaveBeenCalledTimes(1);
    expect(deleteTransaction).toHaveBeenCalledWith("tx-9");
  });
});
