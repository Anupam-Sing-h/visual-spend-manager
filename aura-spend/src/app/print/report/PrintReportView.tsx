"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Printer, ArrowLeft } from "lucide-react";
import {
  useLiveAllTransactions,
  useLiveTransactionsByMonth,
  useLiveCategories,
  useLiveBudgetForMonth,
  useLiveSettings,
} from "@/services/storage/live";
import { formatCents, type SupportedCurrency } from "@/utils/money";
import { format, parseISO } from "date-fns";
import {
  filterLedgerTransactions,
  type LedgerFilters,
} from "@/utils/ledgerQuery";
import {
  formatDayHeader,
  groupTransactionsByDay,
} from "@/utils/ledgerGroups";

interface PrintReportViewProps {
  month?: string;
}

export function PrintReportView({ month: propMonth }: PrintReportViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentMonth = format(new Date(), "yyyy-MM");
  const queryMonth = searchParams?.get("month");
  const month =
    propMonth ||
    (queryMonth && /^\d{4}-\d{2}$/.test(queryMonth) ? queryMonth : currentMonth);

  const transactions = useLiveTransactionsByMonth(month);
  const allTransactions = useLiveAllTransactions();
  const categories = useLiveCategories();
  const budgetConfig = useLiveBudgetForMonth(month);
  const settings = useLiveSettings();

  const [printDate, setPrintDate] = useState<string>("");
  const [todayIso] = useState(() => format(new Date(), "yyyy-MM-dd"));

  useEffect(() => {
    setPrintDate(format(new Date(), "yyyy-MM-dd HH:mm"));
  }, []);

  const currency = (settings?.currencyCode ?? "USD") as SupportedCurrency;

  // Filtered-statement mode (ledger export): any of q/type/cat/from/to in
  // the query re-applies the EXACT ledger filter pipeline over all vault
  // rows, so the printed statement mirrors the filtered on-screen view.
  const isoDateParam = (value: string | null): string | null =>
    value !== null && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
  const filterTypeParam = (value: string | null): LedgerFilters["type"] =>
    value === "expense" || value === "income" || value === "transfer"
      ? value
      : "all";
  const filterQuery = searchParams?.get("q")?.trim() ?? "";
  const filterCat = searchParams?.get("cat") ?? null;
  const filterFrom = isoDateParam(searchParams?.get("from") ?? null);
  const filterTo = isoDateParam(searchParams?.get("to") ?? null);
  const isFilteredMode =
    filterQuery !== "" ||
    filterTypeParam(searchParams?.get("type") ?? null) !== "all" ||
    filterCat !== null ||
    filterFrom !== null ||
    filterTo !== null;

  const filteredTransactions =
    isFilteredMode && allTransactions && categories
      ? filterLedgerTransactions(allTransactions, categories, {
          query: filterQuery,
          type: filterTypeParam(searchParams?.get("type") ?? null),
          categoryId: filterCat,
          dateFrom: filterFrom,
          dateTo: filterTo,
        })
      : null;

  const activeTransactions =
    filteredTransactions ??
    (transactions ?? []).filter((tx) => !tx.isDeleted);

  // Organized order for filtered statements: reverse-chronological day
  // groups with exact subtotals — the same grouping the ledger renders.
  const filteredDayGroups =
    filteredTransactions === null ? null : groupTransactionsByDay(filteredTransactions);

  const filterSummaryParts: string[] = [];
  if (isFilteredMode) {
    if (filterQuery !== "") filterSummaryParts.push(`Search "${filterQuery}"`);
    const ft = filterTypeParam(searchParams?.get("type") ?? null);
    if (ft !== "all") filterSummaryParts.push(`Type: ${ft}`);
    if (filterCat !== null)
      filterSummaryParts.push(
        `Category: ${(categories ?? []).find((c) => c.id === filterCat)?.name ?? "selected"}`
      );
    if (filterFrom !== null || filterTo !== null)
      filterSummaryParts.push(`${filterFrom ?? "…"} → ${filterTo ?? "…"}`);
  }

  // Computations
  const totalExpenseCents = activeTransactions
    .filter((tx) => tx.type === "expense")
    .reduce((sum, tx) => sum + tx.amountCents, 0);

  const totalIncomeCents = activeTransactions
    .filter((tx) => tx.type === "income")
    .reduce((sum, tx) => sum + tx.amountCents, 0);

  const netSavingsCents = totalIncomeCents - totalExpenseCents;
  const budgetCapCents = budgetConfig && budgetConfig.totalBudgetCapCents > 0 ? budgetConfig.totalBudgetCapCents : null;

  // Category breakdown
  const categoryMap = new Map((categories ?? []).map((c) => [c.id, c]));
  const categoryTotals = new Map<string, { count: number; sumCents: number }>();

  for (const tx of activeTransactions) {
    if (tx.type === "expense") {
      const existing = categoryTotals.get(tx.categoryId) ?? { count: 0, sumCents: 0 };
      categoryTotals.set(tx.categoryId, {
        count: existing.count + 1,
        sumCents: existing.sumCents + tx.amountCents,
      });
    }
  }

  const categoryBreakdown = Array.from(categoryTotals.entries())
    .map(([catId, stats]) => {
      const cat = categoryMap.get(catId);
      const percent =
        totalExpenseCents > 0
          ? Math.round((stats.sumCents / totalExpenseCents) * 100)
          : 0;
      return {
        id: catId,
        name: cat?.name ?? "Uncategorized",
        colorHex: cat?.colorHex ?? "#888888",
        count: stats.count,
        sumCents: stats.sumCents,
        percent,
      };
    })
    .sort((a, b) => b.sumCents - a.sumCents);

  let formattedMonth = month;
  try {
    formattedMonth = format(parseISO(`${month}-01`), "MMMM yyyy");
  } catch {
    formattedMonth = month;
  }

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  return (
    <div className="min-h-screen bg-neutral-100 p-4 sm:p-8 print:p-0 print:bg-white text-neutral-900">
      {/* Screen Control Bar (Hidden on print) */}
      <div className="no-print max-w-4xl mx-auto mb-6 flex items-center justify-between bg-white p-4 rounded-xl shadow-sm border border-neutral-200">
        <button
          type="button"
          onClick={() => router.back()}
          data-testid="print-back-button"
          className="flex min-h-11 items-center gap-2 text-sm font-medium text-neutral-600 hover:text-neutral-900 transition-colors"
        >
          <ArrowLeft size={18} />
          Back to Reports
        </button>

        <div className="flex items-center gap-3">
          <span className="text-xs text-neutral-500">
            A4 Portrait · Ink Saver Optimizations Applied
          </span>
          <button
            type="button"
            onClick={handlePrint}
            data-testid="print-trigger-button"
            className="flex min-h-11 items-center gap-2 bg-neutral-900 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-neutral-800 transition-colors shadow-sm"
          >
            <Printer size={16} />
            Print Statement / Save PDF
          </button>
        </div>
      </div>

      {/* Printable Statement Document (A4 Container) */}
      <main
        data-testid="printable-statement"
        className="print-page max-w-4xl mx-auto bg-white p-8 sm:p-12 rounded-2xl shadow-md print:shadow-none border border-neutral-200 print:border-none space-y-8"
      >
        {/* Document Header */}
        <header className="flex items-start justify-between border-b-2 border-neutral-900 pb-6 print-avoid-break">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xl font-bold tracking-tight text-neutral-900">
                AuraSpend
              </span>
              <span className="text-xs font-semibold uppercase px-2 py-0.5 rounded bg-neutral-100 text-neutral-700 border border-neutral-300">
                Financial Statement
              </span>
            </div>
            <h1
              className="text-2xl font-extrabold text-neutral-900 mt-1"
              data-testid="print-month-title"
            >
              {isFilteredMode ? "Filtered Statement" : formattedMonth}
            </h1>
            <p className="text-xs text-neutral-500 mt-1">
              Generated: {printDate || "Offline Snapshot"} · Local Vault (100% Offline)
            </p>
            {isFilteredMode ? (
              <p
                className="text-xs text-neutral-600 mt-1"
                data-testid="print-filter-summary"
              >
                Filters: {filterSummaryParts.join(" · ") || "none"} ·{" "}
                {activeTransactions.length}{" "}
                {activeTransactions.length === 1 ? "record" : "records"}
              </p>
            ) : null}
          </div>

          <div className="text-right text-xs text-neutral-600 space-y-0.5">
            <p className="font-semibold text-neutral-900">AuraSpend v4.0-alpha</p>
            <p>Device-Encrypted Vault</p>
            <p>Currency: {currency}</p>
          </div>
        </header>

        {/* KPI Summary Grid */}
        <section aria-label="Executive Summary" className="print-avoid-break">
          <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-3">
            Monthly Overview
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-4 rounded-lg border border-neutral-200 bg-neutral-50 print:bg-transparent">
              <span className="block text-xs uppercase font-medium text-neutral-500">
                Total Income
              </span>
              <span
                className="block text-xl font-bold text-neutral-900 mt-1 tabular currency-sensitive"
                data-testid="print-kpi-income"
              >
                {formatCents(totalIncomeCents, currency)}
              </span>
            </div>

            <div className="p-4 rounded-lg border border-neutral-200 bg-neutral-50 print:bg-transparent">
              <span className="block text-xs uppercase font-medium text-neutral-500">
                Total Expenses
              </span>
              <span
                className="block text-xl font-bold text-neutral-900 mt-1 tabular currency-sensitive"
                data-testid="print-kpi-spent"
              >
                {formatCents(totalExpenseCents, currency)}
              </span>
            </div>

            <div className="p-4 rounded-lg border border-neutral-200 bg-neutral-50 print:bg-transparent">
              <span className="block text-xs uppercase font-medium text-neutral-500">
                Net Savings
              </span>
              <span
                className="block text-xl font-bold text-neutral-900 mt-1 tabular currency-sensitive"
                data-testid="print-kpi-savings"
              >
                {formatCents(netSavingsCents, currency)}
              </span>
            </div>

            <div className="p-4 rounded-lg border border-neutral-200 bg-neutral-50 print:bg-transparent">
              <span className="block text-xs uppercase font-medium text-neutral-500">
                Monthly Cap
              </span>
              <span
                className="block text-xl font-bold text-neutral-900 mt-1 tabular currency-sensitive"
                data-testid="print-kpi-budget"
              >
                {budgetCapCents !== null
                  ? formatCents(budgetCapCents, currency)
                  : "No Cap Set"}
              </span>
            </div>
          </div>
        </section>

        {/* Category Breakdown Table */}
        <section aria-label="Category Breakdown" className="print-avoid-break space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
            Category Breakdown
          </h2>
          {categoryBreakdown.length === 0 ? (
            <p className="text-sm text-neutral-500 italic">
              No expenses recorded for this month.
            </p>
          ) : (
            <div className="overflow-hidden border border-neutral-200 rounded-lg">
              <table
                className="w-full text-left text-sm"
                data-testid="print-category-table"
              >
                <thead>
                  <tr className="bg-neutral-100 print:bg-transparent text-neutral-700 text-xs uppercase tracking-wider font-semibold border-b border-neutral-300">
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3 text-center">Entries</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-3 text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {categoryBreakdown.map((cat) => (
                    <tr
                      key={cat.id}
                      className="hover:bg-neutral-50 print:hover:bg-transparent"
                    >
                      <td className="py-2 px-3 font-medium text-neutral-900 flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                          style={{ backgroundColor: cat.colorHex }}
                        />
                        {cat.name}
                      </td>
                      <td className="py-2 px-3 text-center text-neutral-600 tabular">
                        {cat.count}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-neutral-900 tabular currency-sensitive">
                        {formatCents(cat.sumCents, currency)}
                      </td>
                      <td className="py-2 px-3 text-right text-neutral-600 tabular font-medium">
                        {cat.percent}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Itemized Transactions Table */}
        <section aria-label="Itemized Transactions" className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
            Itemized Transactions ({activeTransactions.length})
          </h2>
          {activeTransactions.length === 0 ? (
            <p className="text-sm text-neutral-500 italic">
              No transactions recorded for this period.
            </p>
          ) : filteredDayGroups !== null ? (
            <div className="space-y-5" data-testid="print-transactions-table">
              {filteredDayGroups.map((group) => (
                <div key={group.isoDate}>
                  <div className="flex items-baseline justify-between border-b border-neutral-300 pb-1">
                    <h3 className="text-sm font-bold text-neutral-900">
                      {formatDayHeader(group.isoDate, todayIso)}
                    </h3>
                    <span
                      className="text-sm font-semibold tabular text-neutral-900"
                      data-testid="print-day-total"
                    >
                      {formatCents(group.totalCents, currency)}
                    </span>
                  </div>
                  <table className="w-full text-left text-sm">
                    <tbody className="divide-y divide-neutral-200">
                      {group.transactions.map((tx) => {
                        const cat = categoryMap.get(tx.categoryId);
                        const isExpense = tx.type === "expense";
                        return (
                          <tr
                            key={tx.id}
                            className="print-avoid-break hover:bg-neutral-50 print:hover:bg-transparent"
                          >
                            <td className="py-2 px-3 text-neutral-700 tabular whitespace-nowrap text-xs">
                              {tx.date}
                              {tx.time ? ` ${tx.time}` : ""}
                            </td>
                            <td className="py-2 px-3 text-xs uppercase font-semibold text-neutral-600">
                              {tx.type}
                            </td>
                            <td className="py-2 px-3 font-medium text-neutral-900">
                              {cat?.name ?? "Uncategorized"}
                            </td>
                            <td className="py-2 px-3 text-neutral-600 text-xs">
                              <span className="block text-neutral-900">{tx.note || "—"}</span>
                              {tx.tags && tx.tags.length > 0 ? (
                                <span className="text-[11px] text-neutral-400">
                                  {tx.tags.join(", ")}
                                </span>
                              ) : null}
                            </td>
                            <td className="py-2 px-3 text-right font-semibold tabular whitespace-nowrap text-neutral-900 currency-sensitive">
                              {isExpense ? "−" : "+"}
                              {formatCents(tx.amountCents, currency)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-hidden border border-neutral-200 rounded-lg">
              <table
                className="w-full text-left text-sm"
                data-testid="print-transactions-table"
              >
                <thead>
                  <tr className="bg-neutral-100 print:bg-transparent text-neutral-700 text-xs uppercase tracking-wider font-semibold border-b border-neutral-300">
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Note / Tags</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {activeTransactions.map((tx) => {
                    const cat = categoryMap.get(tx.categoryId);
                    const isExpense = tx.type === "expense";
                    return (
                      <tr
                        key={tx.id}
                        className="print-avoid-break hover:bg-neutral-50 print:hover:bg-transparent"
                      >
                        <td className="py-2 px-3 text-neutral-700 tabular whitespace-nowrap text-xs">
                          {tx.date}
                        </td>
                        <td className="py-2 px-3 text-xs uppercase font-semibold text-neutral-600">
                          {tx.type}
                        </td>
                        <td className="py-2 px-3 font-medium text-neutral-900">
                          {cat?.name ?? "Uncategorized"}
                        </td>
                        <td className="py-2 px-3 text-neutral-600 text-xs">
                          <span className="block text-neutral-900">{tx.note || "—"}</span>
                          {tx.tags && tx.tags.length > 0 ? (
                            <span className="text-[11px] text-neutral-400">
                              {tx.tags.join(", ")}
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2 px-3 text-right font-semibold tabular whitespace-nowrap text-neutral-900 currency-sensitive">
                          {isExpense ? "−" : "+"}
                          {formatCents(tx.amountCents, currency)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Footer */}
        <footer className="pt-6 border-t border-neutral-200 flex justify-between items-center text-[11px] text-neutral-400 print-avoid-break">
          <span>AuraSpend Personal Finance · 100% Offline Vault</span>
          <span>Page 1 of 1</span>
        </footer>
      </main>
    </div>
  );
}
