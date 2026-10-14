"use client";

import { useMemo } from "react";
import { format, parseISO } from "date-fns";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarDays, Copy, Plus } from "lucide-react";
import {
  useLiveCategories,
  useLiveSettings,
  useLiveTransactionsByDate,
} from "@/services/storage/live";
import { categoryIcon } from "@/lib/categoryIcons";
import { copyText } from "@/lib/clipboard";
import { useAppStore } from "@/stores/useAppStore";
import { Money } from "@/components/common/Money";
import { GlassButton } from "@/components/common/GlassButton";
import { buildDayCopyText, buildTransactionCopyText } from "@/utils/dayCopy";
import { groupTransactionsByCategory } from "@/utils/transactionGroups";
import type { Transaction } from "@/types/models";

/**
 * Chronological timeline for the selected day (PRD FR-WEEK-02/03 ·
 * stitch screen 2 detail card). Rows open the transaction editor; the CTA
 * opens Quick-Log prefilled with THIS date (FR-DAY-03 fast path). The
 * ledger link mirrors the day drawer's "View full ledger" (RC6-03 parity:
 * week users get the same ledger reachability as month users).
 *
 * Copy parity with DayDetailDrawer (P2-01 redirect): the header icon copies
 * the whole day and every row carries an icon-only copy button — all
 * right-aligned. Row buttons are pointer-only by owner call (icon only, no
 * accessible name, off the tab order); keyboard and screen-reader users
 * copy through the header action instead.
 */
export function DayTimeline() {
  const router = useRouter();
  const activeDate = useAppStore((s) => s.activeDate);
  const transactions = useLiveTransactionsByDate(activeDate ?? "");
  const categories = useLiveCategories();
  const settings = useLiveSettings();
  const openQuickLog = useAppStore((s) => s.openQuickLog);
  const openTransactionEditor = useAppStore((s) => s.openTransactionEditor);

  // Grouped day summary for the header copy (memoized per dataset change,
  // same discipline as CalendarGrid's band resolution). This useMemo MUST
  // live above the early return — hooks run unconditionally every render.
  const breakdown = useMemo(
    () =>
      transactions !== undefined && categories !== undefined
        ? groupTransactionsByCategory(transactions, categories)
        : null,
    [transactions, categories]
  );

  if (
    activeDate === null ||
    transactions === undefined ||
    categories === undefined ||
    breakdown === null
  ) {
    return <DayTimelineSkeleton />;
  }

  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const currencyCode = settings?.currencyCode ?? "USD";
  // Net-cashflow convention (stitch screen 2: "TOTAL: -$142.50"):
  // positive = net inflow, negative = net outflow.
  const totalCents = transactions.reduce(
    (sum, t) => sum + (t.type === "expense" ? -t.amountCents : t.amountCents),
    0
  );

  const totalSign = totalCents > 0 ? "+" : "−";

  const dateLabel = format(parseISO(activeDate), "EEEE, MMM d, yyyy");

  // sonner rides a dynamic import (AppToaster pattern, I21): the toast
  // surface stays out of the calendar's initial graph until a copy actually
  // happens. copyText never throws (failures return false); only the
  // dynamic import can reject (offline chunk load) — then no toast surface
  // exists either.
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

  const handleCopyTransaction = (
    tx: Transaction,
    categoryName: string | null
  ) => {
    void (async () => {
      try {
        const ok = await copyText(
          buildTransactionCopyText(tx, categoryName, currencyCode)
        );
        const { toast } = await import("sonner");
        toast(
          ok ? "Copied transaction" : "Copy failed — clipboard access was blocked"
        );
      } catch {
        // No toast surface available; stay silent.
      }
    })();
  };

  return (
    <section aria-label={`Transactions on ${activeDate}`} className="mt-section-margin">
      <header className="mb-stack-gap flex items-baseline justify-between gap-2">
        <h3 className="text-label uppercase text-text-secondary" suppressHydrationWarning>
          {dateLabel}
        </h3>
        <div className="flex items-center gap-1">
          <span className="text-title tabular currency-sensitive text-text-primary">
            {totalCents === 0 ? (
              "—"
            ) : (
              <>{totalSign}<Money cents={Math.abs(totalCents)} currency={currencyCode} precision="exact" /></>
            )}
          </span>
          {transactions.length > 0 && (
            <button
              type="button"
              data-testid="timeline-copy-day"
              aria-label="Copy day summary"
              title="Copy day summary"
              onClick={handleCopyDay}
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-hairline"
            >
              <Copy size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {transactions.length === 0 ? (
        <div
          data-testid="timeline-empty"
          className="rounded-card border border-dashed border-hairline bg-card p-6 text-center"
        >
          <span
            aria-hidden="true"
            data-testid="timeline-empty-icon"
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent/10"
          >
            <CalendarDays size={22} strokeWidth={1.5} className="text-accent" />
          </span>
          <p className="mt-3 text-title text-text-primary">A quiet day</p>
          <p className="mt-1 text-body text-text-secondary">
            Nothing logged this day.
          </p>
          <div className="mt-stack-gap flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => openQuickLog(activeDate)}
              data-testid="timeline-empty-cta"
              className="text-body font-medium text-accent underline-offset-2 hover:underline"
            >
              Log something for this day
            </button>
            <button
              type="button"
              onClick={() => router.push("/ledger")}
              data-testid="timeline-empty-ledger"
              className="text-body font-medium text-accent underline-offset-2 hover:underline"
            >
              View full ledger
            </button>
          </div>
        </div>
      ) : (
        <>
          <ol className="overflow-hidden rounded-card border border-hairline bg-card">
            {transactions.map((tx, index) => {
              const category = categoryById.get(tx.categoryId);
              const Icon = categoryIcon(category?.icon);
              const isExpense = tx.type === "expense";
              return (
                <li key={tx.id} className={(index > 0 ? "border-t border-hairline " : "") + "flex items-center"}>
                  <button
                    type="button"
                    onClick={() => openTransactionEditor(tx.id, "day")}
                    data-testid="timeline-row"
                    className="flex min-w-0 flex-1 items-center gap-3 px-card-padding py-3 text-left transition-colors hover:bg-hairline"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                      style={{
                        backgroundColor: `${category?.colorHex ?? "#8E8E93"}26`,
                        color: category?.colorHex ?? "#8E8E93",
                      }}
                    >
                      <Icon size={17} strokeWidth={1.5} />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body text-text-primary">
                        {tx.note && tx.note.length > 0
                          ? tx.note
                          : (category?.name ?? "Transaction")}
                      </span>
                      <span className="block truncate text-[12px] text-text-secondary">
                        {category?.name ?? ""}
                        {tx.time !== undefined ? ` · ${tx.time}` : ""}
                      </span>
                    </span>

                    <span
                      className={`text-body tabular currency-sensitive ${
                        isExpense ? "text-text-primary" : "text-mint"
                      }`}
                    >
                      {isExpense ? "−" : "+"}
                      <Money cents={tx.amountCents} currency={currencyCode} precision="exact" />
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="timeline-copy"
                    tabIndex={-1}
                    aria-hidden="true"
                    title="Copy transaction"
                    onClick={() =>
                      handleCopyTransaction(tx, category?.name ?? null)
                    }
                    className="mr-1 flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-hairline"
                  >
                    <Copy size={16} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ol>

          <GlassButton
            variant="glass"
            className="mt-stack-gap w-full"
            onClick={() => openQuickLog(activeDate)}
          >
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            Add Expense for this Day
          </GlassButton>
          <GlassButton
            variant="glass"
            className="mt-2 w-full"
            onClick={() => router.push("/ledger")}
            data-testid="timeline-view-ledger"
          >
            View full ledger
            <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </GlassButton>
        </>
      )}
    </section>
  );
}

function DayTimelineSkeleton() {
  return (
    <section
      aria-label="Transactions"
      aria-busy="true"
      className="mt-section-margin rounded-card border border-hairline bg-card p-6 text-center text-body text-text-secondary"
    >
      Loading…
    </section>
  );
}
