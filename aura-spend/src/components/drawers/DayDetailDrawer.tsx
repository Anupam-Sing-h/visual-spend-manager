"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { ArrowRight, ChevronDown, ChevronUp, Copy, Plus } from "lucide-react";
import { GlassButton } from "@/components/common/GlassButton";
import { SheetShell } from "./SheetShell";
import {
  useLiveCategories,
  useLiveSettings,
  useLiveTransactionsByDate,
} from "@/services/storage/live";
import { categoryIcon } from "@/lib/categoryIcons";
import { copyText } from "@/lib/clipboard";
import { useAppStore } from "@/stores/useAppStore";
import { Money } from "@/components/common/Money";
import { buildDayCopyText } from "@/utils/dayCopy";
import { groupTransactionsByCategory } from "@/utils/transactionGroups";
import { DayTransactionDeleteAction } from "@/components/common/DayTransactionDeleteAction";
import { UNDO_WINDOW_MS } from "@/lib/deleteWithUndo";

/** Day Detail full snap (P2-03): natural capped height — today's behavior,
 *  and the default every open lands on so short days never move at all. */
const DAY_SNAP_FULL: string | number = 1;

/**
 * Day Detail bottom sheet (PRD FR-DAY-01..03 · stitch screen 3).
 *
 * Opens from any calendar cell tap; content is a LIVE query so deleting a
 * row from within updates the groups instantly. Groups sum EXACTLY to the
 * header pill (integer guarantee proven in transactionGroups.test.ts).
 * "Log on this Day" prefills Quick-Log with this sheet's date (FR-DAY-03).
 *
 * Header copy retains the whole-day summary. Row deletion (#9) requires
 * explicit confirmation and offers five-second Undo; no row swipe handlers.
 */
export function DayDetailDrawer() {
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const open = activeDrawer?.name === "day-detail";
  const date = open ? activeDrawer.date : null;

  const transactions = useLiveTransactionsByDate(date ?? "");
  const categories = useLiveCategories();
  const settings = useLiveSettings();
  const closeDrawer = useAppStore((s) => s.closeDrawer);
  const openQuickLog = useAppStore((s) => s.openQuickLog);
  const router = useRouter();
  const openTransactionEditor = useAppStore((s) => s.openTransactionEditor);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [pendingUndo, setPendingUndo] = useState<{ undo: () => void; expiresAt: number } | null>(null);
  useEffect(() => {
    setConfirmingId(null);
    setPendingUndo(null);
  }, [date]);
  useEffect(() => {
    if (pendingUndo === null) return;
    const timer = setTimeout(() => setPendingUndo(null), Math.max(0, pendingUndo.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [pendingUndo]);
  const offerUndo = (undo: () => void) => {
    setPendingUndo({ undo, expiresAt: Date.now() + UNDO_WINDOW_MS });
  };

  const breakdown = useMemo(
    () =>
      date !== null && transactions !== undefined && categories !== undefined
        ? groupTransactionsByCategory(transactions, categories)
        : null,
    [date, transactions, categories]
  );

  // P2-03 snap state lives above the early return (rules-of-hooks) and
  // resets to full on every open for a predictable, flicker-free landing.
  const [snapPoint, setSnapPoint] = useState<string | number | null>(DAY_SNAP_FULL);
  useEffect(() => {
    if (open) setSnapPoint(DAY_SNAP_FULL);
  }, [open]);
  // Snap ENGAGEMENT is measured, not assumed (P2-03 fix): Vaul fractions
  // are relative to the DRAWER height, so a blind half snap would cut
  // short content in two and flash full→half on open. Snap points exist
  // only when the content is taller than half the viewport; short days
  // stay uncontrolled — pixel-identical to before P2-03. The half point
  // is viewport px (true half-screen), never a content fraction.
  const contentRef = useRef<HTMLDivElement>(null);
  const [snapHalfPx, setSnapHalfPx] = useState<string | null>(null);
  const [snappable, setSnappable] = useState(false);
  // Shared tape measure: viewport-px half + tall-content check.
  const measureSnap = useCallback(() => {
    if (!open) return;
    const el = contentRef.current;
    if (el === null) return;
    const halfViewport = Math.round(window.innerHeight * 0.5);
    setSnapHalfPx(`${halfViewport}px`);
    setSnappable(el.scrollHeight > halfViewport);
  }, [open ]);
  useEffect(() => {
    measureSnap();
  }, [open, date, transactions, categories, measureSnap]);
  const daySnapPoints = useMemo<(string | number)[] | undefined>(
    () =>
      snappable && snapHalfPx !== null ? [snapHalfPx, DAY_SNAP_FULL] : undefined,
    [snappable, snapHalfPx]
  );

  if (date === null || breakdown === null) return null;

  const currencyCode = settings?.currencyCode ?? "USD";
  const dateLabel = format(parseISO(date), "EEEE, MMMM d, yyyy");
  // Header copy exists on every non-empty day (review: income-only days
  // must keep the whole-day copy route).
  const hasTransactions =
    breakdown.expenseGroups.length > 0 || breakdown.incomeGroups.length > 0;
  // P2-03: controlled snap mirror for the expand toggle's labelling.
  const expanded = snapPoint === DAY_SNAP_FULL;
  const toggleSnap = () => {
    if (expanded) {
      if (snapHalfPx !== null) setSnapPoint(snapHalfPx);
    } else {
      setSnapPoint(DAY_SNAP_FULL);
    }
  };

  // sonner rides a dynamic import (AppToaster pattern, I21): the toast
  // surface stays out of this drawer chunk until a copy actually happens.
  // copyText never throws (failures return false); only the dynamic import
  // can reject (offline chunk load) — then no toast surface exists either.
  const handleCopyDay = () => {
    void (async () => {
      try {
        const ok = await copyText(
          buildDayCopyText(dateLabel, breakdown, currencyCode)
        );
        const { toast } = await import("sonner");
        toast(
          ok ? "Copied day summary" : "Copy failed — clipboard access was blocked"
        );
      } catch {
        // No toast surface available; stay silent.
      }
    })();
  };


  return (
    <SheetShell
      open={open}
      onOpenChange={(next) => {
        if (!next) closeDrawer();
      }}
      onEscapeKeyDown={(event) => {
        if (confirmingId === null) return;
        // Radix handles Escape in document capture, before row key handlers.
        event.preventDefault();
        contentRef.current?.querySelector<HTMLButtonElement>(
          '[data-testid="day-detail-delete"][aria-expanded="true"]'
        )?.focus();
        setConfirmingId(null);
      }}
      title={`Transactions on ${date}`}
      snapPoints={daySnapPoints}
      activeSnapPoint={snapPoint}
      onSnapPointChange={setSnapPoint}
    >
      {/* Measured for snap engagement (P2-03): plain wrapper, no styling.
          Callback ref (not the effect above) owns attach timing — Vaul
          mounts portal content in a later commit than our first effect. */}
      <div
        ref={(node) => {
          contentRef.current = node;
          if (node !== null) measureSnap();
        }}
      >
      <div className="px-card-padding pb-2 pt-3">
        <h2 ref={headingRef} tabIndex={-1} className="text-title text-text-primary" suppressHydrationWarning>
          {dateLabel}
        </h2>
        <div className="mt-1 flex items-center gap-2">
          <span className="rounded-full border border-hairline bg-card px-3 py-1 text-body tabular text-text-primary">
            Spent <Money cents={breakdown.expenseTotalCents} currency={currencyCode} precision="exact" />
          </span>
          <span className="text-[12px] text-text-secondary">
            {transactions?.length ?? 0} {(transactions?.length ?? 0) === 1 ? "transaction" : "transactions"}
          </span>
          {/* P2-03: keyboard/AT route for snap points (Vaul exposes none).
              Right cluster stays put whether the toggle shows or not. */}
          <div className="ml-auto flex items-center">
          {snappable && (
          <button
            type="button"
            data-testid="day-snap-toggle"
            aria-expanded={expanded}
            aria-label={expanded ? "Collapse day details" : "Expand day details"}
            title={expanded ? "Collapse day details" : "Expand day details"}
            onClick={toggleSnap}
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-hairline"
          >
            {expanded ? (
              <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <ChevronUp size={16} strokeWidth={1.5} aria-hidden="true" />
            )}
          </button>
          )}
          {hasTransactions && (
            <button
              type="button"
              data-testid="copy-day-summary"
              aria-label="Copy day summary"
              title="Copy day summary"
              onClick={handleCopyDay}
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-hairline"
            >
              <Copy size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
          </div>
        </div>
      </div>

      <div className="px-container-margin pb-8">
        {/* Global toast sits outside Vaul's modal focus/pointer boundary. */}
        {pendingUndo !== null && (
          <div role="status" className="mb-stack-gap flex items-center justify-between gap-3 rounded-lg border border-hairline px-3">
            <span className="text-body text-text-secondary">Transaction deleted</span>
            <button type="button" className="min-h-11 px-3 text-body font-medium text-accent"
              onClick={() => {
                if (Date.now() < pendingUndo.expiresAt) pendingUndo.undo();
                setPendingUndo(null);
                headingRef.current?.focus();
              }}>
              Undo
            </button>
          </div>
        )}
        {breakdown.expenseGroups.length === 0 &&
        breakdown.incomeGroups.length === 0 ? (
          <p className="py-6 text-center text-body text-text-secondary">
            Nothing logged on this day yet.
          </p>
        ) : (
          <>
            {/* Expense groups — flat card, hairline separators (I18). */}
            {breakdown.expenseGroups.length > 0 && (
              <ol className="overflow-hidden rounded-card border border-hairline bg-card">
                {breakdown.expenseGroups.map((group, groupIndex) => {
                  const Icon = categoryIcon(group.category?.icon);
                  const color = group.category?.colorHex ?? "#8E8E93";
                  return (
                    <li
                      key={group.category?.id ?? "unknown"}
                      className={groupIndex > 0 ? "border-t border-hairline" : undefined}
                    >
                      <div className="flex items-center gap-2 px-3 pt-2">
                        <span
                          aria-hidden="true"
                          className="flex h-7 w-7 items-center justify-center rounded-full"
                          style={{ backgroundColor: `${color}26`, color }}
                        >
                          <Icon size={14} strokeWidth={1.5} />
                        </span>
                        <span className="row-title text-[13px] font-semibold text-text-primary">
                          {group.category?.name ?? "Uncategorized"}
                        </span>
                        <span className="row-amount text-[13px] tabular font-semibold text-text-primary">
                          <Money cents={group.subtotalCents} currency={currencyCode} precision="exact" />
                        </span>
                      </div>

                      <ol>
                        {group.transactions.map((tx) => (
                          <li key={tx.id} className="flex flex-wrap items-center">
                            <button
                              type="button"
                              data-testid="day-detail-row"
                              onClick={() => openTransactionEditor(tx.id, "day")}
                              className="flex min-h-11 min-w-0 flex-1 items-baseline justify-between gap-3 px-3 py-2 pl-12 text-left transition-colors hover:bg-hairline"
                            >
                              <span className="row-title text-body text-text-secondary">
                                {tx.note && tx.note.length > 0
                                  ? tx.note
                                  : (group.category?.name ?? "Transaction")}
                                {tx.time !== undefined ? (
                                  <span className="ml-2 text-[11px]">{tx.time}</span>
                                ) : null}
                              </span>
                              <span className="row-amount text-body tabular text-text-primary">
                                −<Money cents={tx.amountCents} currency={currencyCode} precision="exact" />
                              </span>
                            </button>
                            <DayTransactionDeleteAction
                              key={`${date}-${tx.id}`}
                              transaction={tx}
                              label={tx.note || group.category?.name || "transaction"}
                              testId="day-detail-delete"
                              confirming={confirmingId === tx.id}
                              onConfirmChange={(next) => setConfirmingId(next ? tx.id : null)}
                              onDeleted={() => headingRef.current?.focus()}
                              onUndoReady={offerUndo}
                            />
                          </li>
                        ))}
                      </ol>
                    </li>
                  );
                })}
              </ol>
            )}

            {/* Income rows live apart from expense groups. */}
            {breakdown.incomeGroups.length > 0 && (
                <ol className="mt-stack-gap overflow-hidden rounded-card border border-hairline bg-card">
                  {breakdown.incomeGroups.flatMap((group) =>
                    group.transactions.map((tx) => (
                      <li key={tx.id} className="flex flex-wrap items-center">
                        <button
                          type="button"
                            data-testid="day-detail-row-income"
                            onClick={() => openTransactionEditor(tx.id, "day")}
                          className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-hairline"
                        >
                          <span className="row-title text-body text-text-secondary">
                            Income · {group.category?.name ?? "Uncategorized"}
                          </span>
                          <span className="row-amount text-body tabular text-mint">
                            +<Money cents={tx.amountCents} currency={currencyCode} precision="exact" />
                          </span>
                        </button>
                        <DayTransactionDeleteAction
                          key={`${date}-${tx.id}`}
                          transaction={tx}
                          label={tx.note || group.category?.name || "transaction"}
                          testId="day-detail-delete"
                          confirming={confirmingId === tx.id}
                          onConfirmChange={(next) => setConfirmingId(next ? tx.id : null)}
                          onDeleted={() => headingRef.current?.focus()}
                          onUndoReady={offerUndo}
                        />
                      </li>
                    ))
                  )}
                </ol>
            )}
          </>
        )}

        <GlassButton
          variant="solid"
          className="mt-stack-gap w-full"
          onClick={() => openQuickLog(date)}
          data-testid="log-on-this-day"
        >
          <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
          Add Expense for this Day
        </GlassButton>
        <GlassButton
          className="mt-2 w-full"
          onClick={() => {
            closeDrawer();
            router.push("/ledger");
          }}
          data-testid="view-full-ledger"
        >
          View full ledger
          <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
        </GlassButton>
        </div>
      </div>
    </SheetShell>
  );
}
