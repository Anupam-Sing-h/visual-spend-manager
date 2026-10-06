"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { ArrowRight, Plus } from "lucide-react";
import { GlassButton } from "@/components/common/GlassButton";
import { SheetShell } from "./SheetShell";
import {
  useLiveCategories,
  useLiveSettings,
  useLiveTransactionsByDate,
} from "@/services/storage/live";
import { categoryIcon } from "@/lib/categoryIcons";
import { useAppStore } from "@/stores/useAppStore";
import { Money } from "@/components/common/Money";
import { groupTransactionsByCategory } from "@/utils/transactionGroups";

/**
 * Day Detail bottom sheet (PRD FR-DAY-01..03 · stitch screen 3).
 *
 * Opens from any calendar cell tap; content is a LIVE query so deleting a
 * row from within updates the groups instantly. Groups sum EXACTLY to the
 * header pill (integer guarantee proven in transactionGroups.test.ts).
 * "Log on this Day" prefills Quick-Log with this sheet's date (FR-DAY-03).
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

  const breakdown = useMemo(
    () =>
      date !== null && transactions !== undefined && categories !== undefined
        ? groupTransactionsByCategory(transactions, categories)
        : null,
    [date, transactions, categories]
  );

  if (date === null || breakdown === null) return null;

  const currencyCode = settings?.currencyCode ?? "USD";

  return (
    <SheetShell
      open={open}
      onOpenChange={(next) => {
        if (!next) closeDrawer();
      }}
      title={`Transactions on ${date}`}
    >
      <div className="px-card-padding pb-2 pt-3">
        <h2 className="text-title text-text-primary" suppressHydrationWarning>
          {format(parseISO(date), "EEEE, MMMM d, yyyy")}
        </h2>
        <div className="mt-1 flex items-center gap-2">
          <span className="rounded-full border border-hairline bg-card px-3 py-1 text-body tabular text-text-primary">
            Spent <Money cents={breakdown.expenseTotalCents} currency={currencyCode} precision="exact" />
          </span>
          <span className="text-[12px] text-text-secondary">
            {transactions?.length ?? 0} {(transactions?.length ?? 0) === 1 ? "transaction" : "transactions"}
          </span>
        </div>
      </div>

      <div className="px-container-margin pb-8">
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
                        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-text-primary">
                          {group.category?.name ?? "Uncategorized"}
                        </span>
                        <span className="text-[13px] tabular font-semibold text-text-primary">
                          <Money cents={group.subtotalCents} currency={currencyCode} precision="exact" />
                        </span>
                      </div>

                      <ol>
                        {group.transactions.map((tx) => (
                          <li key={tx.id}>
                            <button
                              type="button"
                              data-testid="day-detail-row"
                              onClick={() => openTransactionEditor(tx.id)}
                              className="flex w-full items-baseline justify-between gap-3 px-3 py-2 pl-12 text-left transition-colors hover:bg-hairline"
                            >
                              <span className="min-w-0 truncate text-body text-text-secondary">
                                {tx.note && tx.note.length > 0
                                  ? tx.note
                                  : (group.category?.name ?? "Transaction")}
                                {tx.time !== undefined ? (
                                  <span className="ml-2 text-[11px]">{tx.time}</span>
                                ) : null}
                              </span>
                              <span className="shrink-0 text-body tabular text-text-primary">
                                −<Money cents={tx.amountCents} currency={currencyCode} precision="exact" />
                              </span>
                            </button>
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
                    <li key={tx.id}>
                      <button
                        type="button"
                        data-testid="day-detail-row-income"
                        onClick={() => openTransactionEditor(tx.id)}
                        className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-hairline"
                      >
                        <span className="text-body text-text-secondary">
                          Income · {group.category?.name ?? "Uncategorized"}
                        </span>
                        <span className="text-body tabular text-mint">
                          +<Money cents={tx.amountCents} currency={currencyCode} precision="exact" />
                        </span>
                      </button>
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
    </SheetShell>
  );
}
