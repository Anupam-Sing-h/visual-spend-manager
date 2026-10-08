"use client";

import { format, parseISO } from "date-fns";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarDays, Plus } from "lucide-react";
import {
  useLiveCategories,
  useLiveSettings,
  useLiveTransactionsByDate,
} from "@/services/storage/live";
import { categoryIcon } from "@/lib/categoryIcons";
import { useAppStore } from "@/stores/useAppStore";
import { Money } from "@/components/common/Money";
import { GlassButton } from "@/components/common/GlassButton";

/**
 * Chronological timeline for the selected day (PRD FR-WEEK-02/03 ·
 * stitch screen 2 detail card). Rows open the transaction editor; the CTA
 * opens Quick-Log prefilled with THIS date (FR-DAY-03 fast path). The
 * ledger link mirrors the day drawer's "View full ledger" (RC6-03 parity:
 * week users get the same ledger reachability as month users).
 */
export function DayTimeline() {
  const router = useRouter();
  const activeDate = useAppStore((s) => s.activeDate);
  const transactions = useLiveTransactionsByDate(activeDate ?? "");
  const categories = useLiveCategories();
  const settings = useLiveSettings();
  const openQuickLog = useAppStore((s) => s.openQuickLog);
  const openTransactionEditor = useAppStore((s) => s.openTransactionEditor);

  if (activeDate === null || transactions === undefined || categories === undefined) {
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

  return (
    <section aria-label={`Transactions on ${activeDate}`} className="mt-section-margin">
      <header className="mb-stack-gap flex items-baseline justify-between gap-2">
        <h3 className="text-label uppercase text-text-secondary" suppressHydrationWarning>
          {format(parseISO(activeDate), "EEEE, MMM d, yyyy")}
        </h3>
        <span className="text-title tabular currency-sensitive text-text-primary">
          {totalCents === 0 ? (
            "—"
          ) : (
            <>{totalSign}<Money cents={Math.abs(totalCents)} currency={currencyCode} precision="exact" /></>
          )}
        </span>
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
                <li key={tx.id} className={index > 0 ? "border-t border-hairline" : undefined}>
                  <button
                    type="button"
                    onClick={() => openTransactionEditor(tx.id)}
                    data-testid="timeline-row"
                    className="flex w-full items-center gap-3 px-card-padding py-3 text-left transition-colors hover:bg-hairline"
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
