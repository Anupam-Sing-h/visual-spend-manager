"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { CheckCircle2, SkipForward, Trash2 } from "lucide-react";
import { SheetShell } from "./SheetShell";
import { GlassButton } from "@/components/common/GlassButton";
import {
  useLiveActiveBills,
  useLiveCategories,
  useLiveBillById,
  useLiveSettings,
} from "@/services/storage/live";
import { useRepository } from "@/components/providers/StorageProvider";
import { categoryIcon } from "@/lib/categoryIcons";
import { useAppStore } from "@/stores/useAppStore";
import { useHapticFeedback } from "@/hooks/useHapticFeedback";
import { Money } from "@/components/common/Money";
import { diffDays } from "@/utils/billProjection";

function currentIsoDate(): string {
  return format(new Date(), "yyyy-MM-dd");
}

const FREQUENCY_LABEL: Record<string, string> = {
  weekly: "Repeats weekly",
  monthly: "Repeats monthly",
  yearly: "Repeats yearly",
};

interface BillDetailDrawerProps {
  /** Optional date anchor for test isolation or calendar context; falls back to activeDate or current date. */
  todayIso?: string;
}

/**
 * Recurring Bill Detail sheet (PRD FR-BILL-01..03 · stitch screen 6).
 *
 * Mark Paid materializes the dated transaction and advances the definition
 * atomically; Skip dismisses the occurrence without one; the auto-log
 * toggle opts future cycles into boot-time catch-up materialization
 * (`materializeAutoLogBills`). Delete is a two-tap confirm soft tombstone.
 */
export function BillDetailDrawer({ todayIso }: BillDetailDrawerProps = {}) {
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const activeDate = useAppStore((s) => s.activeDate);
  const open = activeDrawer?.name === "bill-detail";
  const billId =
    open && activeDrawer.name === "bill-detail" ? activeDrawer.billId : null;

  const bill = useLiveBillById(billId);
  const bills = useLiveActiveBills();
  void bills;
  const categories = useLiveCategories();
  const settings = useLiveSettings();
  const getRepository = useRepository();
  const closeDrawer = useAppStore((s) => s.closeDrawer);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  // P0-12: bill-paid commits, destructive confirm warns (Tier 1 no-op off-Android).
  const haptics = useHapticFeedback();

  if (open && bill !== undefined && bill === null) {
    // Loaded but gone (deleted elsewhere): close silently.
    return null;
  }

  const currency = settings?.currencyCode ?? "USD";
  const category = categories?.find((c) => c.id === bill?.categoryId);
  const Icon = categoryIcon(bill?.icon ?? category?.icon);
  const referenceToday = todayIso ?? activeDate ?? currentIsoDate();
  // diffDays(from, to) = to − from; overdue ⇔ due date lies BEFORE reference today.
  const daysUntilDue =
    bill !== null && bill !== undefined
      ? diffDays(referenceToday, bill.nextDueDate)
      : 0;
  const isOverdue = daysUntilDue < 0;

  async function handleMarkPaid(): Promise<void> {
    if (billId === null || busy) return;
    setBusy(true);
    try {
      const repository = await getRepository();
      await repository.markBillPaid(billId);
      haptics.commit();
      closeDrawer();
    } finally {
      setBusy(false);
    }
  }

  async function handleSkip(): Promise<void> {
    if (billId === null || busy) return;
    setBusy(true);
    try {
      const repository = await getRepository();
      await repository.skipBillOccurrence(billId);
      closeDrawer();
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleAutoLog(next: boolean): Promise<void> {
    if (billId === null || bill === null || bill === undefined) return;
    const repository = await getRepository();
    await repository.updateBill(billId, { autoLog: next });
  }

  async function handleDelete(): Promise<void> {
    if (billId === null) return;
    haptics.error();
    const repository = await getRepository();
    void repository.deleteBill(billId);
    closeDrawer();
  }

  return (
    <SheetShell
      open={open}
      onOpenChange={(next) => {
        if (!next) closeDrawer();
      }}
      title="Recurring bill"
    >
      <div className="flex flex-col items-center px-container-margin pb-4 pt-4">
        {bill === null || bill === undefined ? (
          <p className="py-6 text-body text-text-secondary">Loading…</p>
        ) : (
          <>
            <span
              aria-hidden="true"
              className="flex h-14 w-14 items-center justify-center rounded-full"
              style={{ backgroundColor: `${bill.colorHex}26`, color: bill.colorHex }}
            >
              <Icon size={26} strokeWidth={1.5} />
            </span>
            <h2 className="mt-stack-gap text-title text-text-primary">
              {bill.title}
            </h2>
            <p className="text-body text-text-secondary">
              {category?.name ?? "Uncategorized"} ·{" "}
              {FREQUENCY_LABEL[bill.frequency]}
            </p>

            <p className="mt-stack-gap text-[40px] font-bold leading-none tracking-tight text-text-primary tabular">
              <Money cents={bill.amountCents} currency={currency} precision="exact" />
            </p>
            <p className="mt-1 text-body text-text-secondary" suppressHydrationWarning>
              Due {format(parseISO(bill.nextDueDate), "EEEE, MMM d, yyyy")}
            </p>

            {/* Status pill */}
            <span
              data-testid="bill-status"
              data-overdue={isOverdue ? "true" : undefined}
              className="mt-stack-gap rounded-full border border-hairline px-3 py-1 text-label uppercase"
              style={{
                color: isOverdue
                  ? "var(--tint-coral-fg)"
                  : "var(--text-secondary)",
              }}
            >
              {isOverdue ? "Overdue" : "Upcoming"}
            </span>

            {/* Auto-log opt-in (FR-BILL-02) */}
            <label className="mt-stack-gap flex w-full items-center justify-between rounded-card border border-hairline bg-card px-card-padding py-3">
              <span className="text-body text-text-primary">
                Auto-log future cycles
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={bill.autoLog}
                onChange={(event) =>
                  void handleToggleAutoLog(event.target.checked)
                }
                data-testid="auto-log-toggle"
                aria-label="Automatically log future occurrences"
                className="h-6 w-11 appearance-none rounded-full bg-hairline transition-colors checked:bg-accent relative before:absolute before:top-0.5 before:left-0.5 before:h-5 before:w-5 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-5"
              />
            </label>

            <GlassButton
              variant="solid"
              className="mt-stack-gap w-full"
              onClick={() => void handleMarkPaid()}
              disabled={busy}
              data-testid="mark-paid"
            >
              <CheckCircle2 size={16} strokeWidth={1.75} aria-hidden="true" />
              Mark as Paid
            </GlassButton>

            <button
              type="button"
              onClick={() => void handleSkip()}
              disabled={busy}
              data-testid="skip-occurrence"
              className="mt-stack-gap flex min-h-11 items-center gap-2 text-body text-text-secondary hover:text-text-primary"
            >
              <SkipForward size={15} strokeWidth={1.5} aria-hidden="true" />
              Skip this occurrence
            </button>

            {confirmDelete ? (
              <div className="mt-stack-gap flex w-full gap-2">
                <button
                  type="button"
                  onClick={handleDelete}
                  data-testid="bill-delete-confirm"
                  className="min-h-11 flex-1 rounded-xl bg-coral/15 text-body font-semibold text-coral"
                >
                  Confirm delete bill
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
                data-testid="bill-delete-start"
                className="mt-section-margin flex min-h-11 items-center gap-2 text-body text-coral"
              >
                <Trash2 size={15} strokeWidth={1.5} aria-hidden="true" />
                Delete this recurring bill
              </button>
            )}
          </>
        )}
      </div>
    </SheetShell>
  );
}
