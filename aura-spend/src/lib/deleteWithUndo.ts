import type { Transaction } from "@/types/models";
import type { IExpenseRepository } from "@/services/storage/IExpenseRepository";

/**
 * Delete-with-undo pipeline (PRD FR-LOG-05 · FR-X-04 · S03-T11).
 *
 * The full row is snapshotted BEFORE the soft tombstone; the undo action
 * writes that snapshot back verbatim (resurrecting `isDeleted:false`), so
 * restoration is FIELD-EXACT — including tags, note and receipt linkage.
 *
 * Last-intent-wins race rule (documented + tested): if other mutations land
 * between delete and undo, undo still restores the DELETE-MOMENT snapshot,
 * deliberately clobbering any interim edits — the user's final intent was
 * "this row as it was when I deleted it".
 */

export const UNDO_WINDOW_MS = 5000;

export interface ToasterApi {
  /** Sonner-compatible toast surface. */
  toast: (
    message: string,
    options?: {
      duration?: number;
      action?: { label: string; onClick: () => void };
      onAutoClose?: () => void;
    }
  ) => void;
}

export function deleteWithUndo(
  repository: IExpenseRepository,
  transaction: Transaction,
  toaster: ToasterApi,
  onDeleted?: () => void
): void {
  const snapshot: Transaction = { ...transaction };

  void repository.deleteTransaction(transaction.id);
  onDeleted?.();

  let undone = false;

  toaster.toast("Expense deleted", {
    duration: UNDO_WINDOW_MS,
    action: {
      label: "Undo",
      onClick: () => {
        if (undone) return;
        undone = true;
        // Field-exact resurrect: the delete-moment snapshot wins over any
        // interim mutation (last-intent-wins).
        void repository.updateTransaction(transaction.id, snapshot).catch((cause: unknown) => {
          toaster.toast(cause instanceof Error ? cause.message : "Could not restore expense.");
        });
      },
    },
  });
}
