import { format, parseISO } from "date-fns";
import type { Transaction } from "@/types/models";
import type { IExpenseRepository } from "@/services/storage/IExpenseRepository";
import { UNDO_WINDOW_MS, type ToasterApi } from "@/lib/deleteWithUndo";

/**
 * Save confirmation with Undo (Premium UX P0-03 · mirrors FR-LOG-05).
 *
 * Quick-Log closes optimistically, so a save that lands on a day that is
 * off-screen used to be invisible. This toast states WHAT was saved and
 * WHERE ("₹450.00 · Restaurants · Tue, Sep 15") and offers a 5-second Undo
 * that soft-tombstones the new row — the same recoverable delete path as
 * deleteWithUndo. Adds zero taps to the 2-tap flow (I15).
 */
export function savedToastMessage(
  amountLabel: string,
  categoryName: string | undefined,
  isoDate: string,
  todayIso: string
): string {
  const when =
    isoDate === todayIso ? "Today" : format(parseISO(isoDate), "EEE, MMM d");
  return [amountLabel, categoryName, when].filter(Boolean).join(" · ");
}

export function announceSavedWithUndo(
  repository: IExpenseRepository,
  saved: Transaction,
  message: string,
  toaster: ToasterApi
): void {
  let undone = false;
  toaster.toast(message, {
    duration: UNDO_WINDOW_MS,
    action: {
      label: "Undo",
      onClick: () => {
        if (undone) return;
        undone = true;
        void repository.deleteTransaction(saved.id);
      },
    },
  });
}
