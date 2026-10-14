"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { SheetShell } from "./SheetShell";
import { NumpadKeypad } from "./NumpadKeypad";
import {
  TransactionDetailsFields,
  type DetailsState,
  type RecurrenceChoice,
} from "./TransactionDetailsFields";
import { GlassButton } from "@/components/common/GlassButton";
import { useRepository } from "@/components/providers/StorageProvider";
import {
  useLiveTransactionById,
} from "@/services/storage/live";
import { deleteWithUndo } from "@/lib/deleteWithUndo";
import { useHapticFeedback } from "@/hooks/useHapticFeedback";
import { toast } from "sonner";
import { parseAmountToCents } from "@/utils/money";
import { useAppStore } from "@/stores/useAppStore";

function toDisplay(cents: number): string {
  const whole = Math.floor(cents / 100).toString();
  const frac = (cents % 100).toString().padStart(2, "0");
  return frac === "00" ? whole : `${whole}.${frac}`;
}

/**
 * Edit / delete sheet (PRD FR-LOG-05 · FR-X-04 · stitch screen 5 fields).
 *
 * Reuses the T10 details fields verbatim. Save merges ONLY the edited
 * dimensions — untouched base fields (id/createdAt/receipt link) survive
 * the round-trip via full-record revalidation. Delete is a two-tap confirm
 * (never one-tap destructive, DEVOPS §9) followed by the 5 s undo toast;
 * the sheet closes on either outcome and live queries repaint instantly.
 */
export function TransactionEditSheet() {
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const open = activeDrawer?.name === "edit-transaction";
  const transactionId =
    open && activeDrawer.name === "edit-transaction"
      ? activeDrawer.transactionId
      : null;
  // Ledger-only save commit (owner call): day-surface edits open this same
  // sheet, but their saves stay silent — the origin travels in the payload.
  const editorOrigin =
    open && activeDrawer.name === "edit-transaction"
      ? activeDrawer.origin
      : null;

  const transaction = useLiveTransactionById(transactionId);
  const getRepository = useRepository();
  const closeDrawer = useAppStore((s) => s.closeDrawer);
  // P0-12: two-tap destructive confirm warns (Tier 1 no-op off-Android).
  const haptics = useHapticFeedback();

  const [display, setDisplay] = useState("0");
  const [details, setDetails] = useState<DetailsState>({
    date: "",
    note: "",
    tags: [],
    recurrence: "none",
  });
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [hydratedId, setHydratedId] = useState<string | null>(null);

  // Hydrate editing state once per transaction (live updates to untouched
  // fields never clobber in-progress edits).
  useEffect(() => {
    if (!open) {
      setHydratedId(null);
      return;
    }
    if (
      transaction === undefined ||
      transaction === null ||
      hydratedId === transaction.id
    ) {
      return;
    }
    setDisplay(toDisplay(transaction.amountCents));
    setDetails({
      date: transaction.date,
      note: transaction.note ?? "",
      tags: transaction.tags ?? [],
      recurrence:
        transaction.isRecurring && transaction.recurringFrequency
          ? transaction.recurringFrequency
          : "none",
    });
    setReceiptFile(null);
    setConfirmDelete(false);
    setHydratedId(transaction.id);
  }, [open, transaction, hydratedId]);

  /** Boundary guard mirroring FR-LOG-04. */
  const invalid =
    display.length === 0 ||
    parseAmountToCents(display) === null ||
    details.note.length > 500 ||
    details.tags.length > 5;

  async function handleSave(): Promise<void> {
    if (transactionId === null || transaction === null || invalid) return;
    const cents = parseAmountToCents(display);
    if (cents === null || cents <= 0) return;

    closeDrawer();
    const repository = await getRepository();
    await repository.updateTransaction(transactionId, {
      amountCents: cents,
      date: details.date,
      note: details.note.length > 0 ? details.note : undefined,
      tags: details.tags.length > 0 ? details.tags : undefined,
      isRecurring: details.recurrence !== "none",
      recurringFrequency:
        details.recurrence === "none"
          ? undefined
          : (details.recurrence as Exclude<RecurrenceChoice, "none">),
    });
    // P2-10 follow-up: ledger saves commit like Quick-Log (day-surface
    // saves stay silent per the origin gate above; delete warns everywhere).
    if (editorOrigin === "ledger") haptics.commit();
    toast.success("Changes saved");
  }

  async function handleDelete(): Promise<void> {
    if (transactionId === null || transaction === null || transaction === undefined) return;
    haptics.error();
    closeDrawer();
    const repository = await getRepository();
    deleteWithUndo(repository, transaction, { toast });
  }

  return (
    <SheetShell
      open={open}
      onOpenChange={(next) => {
        if (!next) closeDrawer();
      }}
      title="Edit transaction"
    >
      <div className="flex flex-col gap-stack-gap px-container-margin pb-10 pt-2">
        {transaction === null ? (
          <p className="py-6 text-center text-body text-text-secondary">
            This transaction no longer exists.
          </p>
        ) : (
          <>
            <h2 className="text-title text-text-primary">Edit expense</h2>

            <NumpadKeypad display={display} onDisplayChange={setDisplay} />

            <div className="flex justify-center">
              <span
                className="rounded-full border border-hairline bg-card px-3 py-1 text-body tabular text-text-primary"
                data-testid="edit-amount-display"
              >
                New total: {display}
              </span>
            </div>

            <TransactionDetailsFields
              state={details}
              onChange={(next) => setDetails((cur) => ({ ...cur, ...next }))}
              receiptFile={receiptFile}
              onReceiptFileChange={setReceiptFile}
              onError={() => undefined}
            />

            <GlassButton
              variant="solid"
              className="w-full"
              disabled={invalid}
              onClick={() => void handleSave()}
              data-testid="edit-save"
            >
              Save changes
            </GlassButton>

            {confirmDelete ? (
              <div
                className="flex gap-stack-gap"
                data-testid="delete-confirm-group"
              >
                <button
                  type="button"
                  onClick={handleDelete}
                  data-testid="delete-confirm-yes"
                  className="min-h-11 flex-1 rounded-xl bg-coral/15 text-body font-semibold text-coral"
                >
                  Confirm delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-11 flex-1 rounded-xl border border-hairline text-body text-text-secondary"
                >
                  Keep it
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                data-testid="delete-start"
                className="mx-auto flex min-h-11 items-center gap-2 px-4 text-body text-coral"
              >
                <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
                Delete expense
              </button>
            )}
          </>
        )}
      </div>
    </SheetShell>
  );
}
