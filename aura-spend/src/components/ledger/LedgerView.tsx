"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import {
  useLiveAllTransactions,
  useLiveCategories,
  useLiveSettings,
} from "@/services/storage/live";
import { useAppStore } from "@/stores/useAppStore";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { CategoryNode } from "@/types/models";
import {
  filterLedgerTransactions,
  type LedgerFilters,
} from "@/utils/ledgerQuery";
import { formatCents, type SupportedCurrency } from "@/utils/money";
import { cn } from "@/lib/cn";

/**
 * LedgerView — searchable / filterable transaction ledger
 * (S05-T09 · PRD FR-LDG-01/02 · stitch c11b464a…).
 *
 * Query layer is client-side over indexed sets; search is debounced
 * 200 ms (I/O burst proof). Active-filter chip bar and clear-all are
 * URL-less state deterministically (no query params). The category-subtree
 * chip is the deep-link contract: reports sets `subtreeFilterId` and
 * ledger consumes it — proven identical to manual chip selection.
 */

export function LedgerView() {
  const allTransactions = useLiveAllTransactions();
  const categories = useLiveCategories();
  const settings = useLiveSettings();

  const currency = (settings?.currencyCode ?? "USD") as SupportedCurrency;

  const subtreeFilterId = useAppStore((s) => s.subtreeFilterId);
  const setSubtreeFilter = useAppStore((s) => s.setSubtreeFilter);

  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 200);
  const [type, setType] = useState<LedgerFilters["type"]>("all");
  const [dateFrom, setDateFrom] = useState<string | null>(null);
  const [dateTo, setDateTo] = useState<string | null>(null);

  const filters: LedgerFilters = useMemo(
    () => ({
      query: debouncedQuery,
      type,
      categoryId: subtreeFilterId,
      dateFrom,
      dateTo,
    }),
    [debouncedQuery, type, subtreeFilterId, dateFrom, dateTo]
  );

  const filtered = useMemo(() => {
    if (!allTransactions || !categories) return null;
    return filterLedgerTransactions(allTransactions, categories, filters);
  }, [allTransactions, categories, filters]);

  const categoryById = useMemo(() => {
    if (!categories) return new Map<string, CategoryNode>();
    return new Map(categories.map((c) => [c.id, c]));
  }, [categories]);

  const hasActiveFilters =
    debouncedQuery.trim() !== "" ||
    type !== "all" ||
    subtreeFilterId !== null ||
    dateFrom !== null ||
    dateTo !== null;

  const clearAll = () => {
    setQuery("");
    setType("all");
    setSubtreeFilter(null);
    setDateFrom(null);
    setDateTo(null);
  };

  if (filtered === null) {
    return (
      <div
        role="status"
        aria-label="Loading ledger"
        aria-busy="true"
        data-testid="ledger-loading"
        className="h-64 animate-pulse rounded-card border border-hairline bg-card"
      />
    );
  }

  return (
    <div data-testid="ledger-view" className="flex flex-col gap-stack-gap">
      {/* Search + Filter controls */}
      <div className="flex flex-col gap-2">
        <input
          type="search"
          placeholder="Search notes, categories, tags"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search transactions"
          data-testid="ledger-search"
          className="min-h-11 rounded-card border border-hairline bg-card px-3 text-body text-text-primary placeholder:text-text-secondary"
        />
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Filter by type"
            value={type}
            onChange={(e) => setType(e.target.value as LedgerFilters["type"])}
            data-testid="ledger-type-filter"
            className="min-h-11 rounded-full border border-hairline bg-card px-3 text-body text-text-primary"
          >
            <option value="all">All types</option>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
            <option value="transfer">Transfer</option>
          </select>

          <select
            aria-label="Filter by category"
            value={subtreeFilterId ?? ""}
            onChange={(e) => setSubtreeFilter(e.target.value || null)}
            data-testid="ledger-category-filter"
            className="min-h-11 rounded-full border border-hairline bg-card px-3 text-body text-text-primary"
          >
            <option value="">All categories</option>
            {(categories ?? []).map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label="Filter from date"
            value={dateFrom ?? ""}
            onChange={(e) => setDateFrom(e.target.value || null)}
            data-testid="ledger-date-from"
            className="min-h-11 rounded-full border border-hairline bg-card px-3 text-body text-text-primary"
          />
          <input
            type="date"
            aria-label="Filter to date"
            value={dateTo ?? ""}
            onChange={(e) => setDateTo(e.target.value || null)}
            data-testid="ledger-date-to"
            className="min-h-11 rounded-full border border-hairline bg-card px-3 text-body text-text-primary"
          />
        </div>
      </div>

      {/* Active-filter chip bar */}
      {hasActiveFilters ? (
        <div
          role="group"
          aria-label="Active filters"
          data-testid="ledger-active-filters"
          className="flex flex-wrap items-center gap-2"
        >
          {debouncedQuery.trim() !== "" ? (
            <span
              data-testid="ledger-chip-query"
              className="flex min-h-8 items-center gap-1 rounded-full border border-hairline bg-card px-3 text-body text-text-primary"
            >
              Search: {debouncedQuery}
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery("")}
                className="rounded-full p-1"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </span>
          ) : null}
          {type !== "all" ? (
            <span
              data-testid="ledger-chip-type"
              className="flex min-h-8 items-center gap-1 rounded-full border border-hairline bg-card px-3 text-body text-text-primary"
            >
              Type: {type}
              <button
                type="button"
                aria-label="Clear type filter"
                onClick={() => setType("all")}
                className="rounded-full p-1"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </span>
          ) : null}
          {subtreeFilterId !== null ? (
            <span
              data-testid="ledger-chip-category"
              className="flex min-h-8 items-center gap-1 rounded-full border border-hairline bg-card px-3 text-body text-text-primary"
            >
              Category: {categoryById.get(subtreeFilterId)?.name ?? subtreeFilterId}
              <button
                type="button"
                aria-label="Clear category filter"
                onClick={() => setSubtreeFilter(null)}
                className="rounded-full p-1"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </span>
          ) : null}
          {dateFrom !== null || dateTo !== null ? (
            <span
              data-testid="ledger-chip-date"
              className="flex min-h-8 items-center gap-1 rounded-full border border-hairline bg-card px-3 text-body text-text-primary"
            >
              Date: {dateFrom ?? "…"} → {dateTo ?? "…"}
              <button
                type="button"
                aria-label="Clear date filter"
                onClick={() => {
                  setDateFrom(null);
                  setDateTo(null);
                }}
                className="rounded-full p-1"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </span>
          ) : null}
          <button
            type="button"
            onClick={clearAll}
            data-testid="ledger-clear-all"
            className="min-h-8 rounded-full bg-accent px-3 text-body text-white"
          >
            Clear all
          </button>
        </div>
      ) : null}

      {/* Record summary (reuses group subtotal discipline for cross-check) */}
      <p className="text-body tabular text-text-secondary" data-testid="ledger-summary">
        {filtered.length} {filtered.length === 1 ? "record" : "records"}
        {filtered.length > 0 ? ` · ${formatCents(filtered.reduce((s, tx) => s + tx.amountCents, 0), currency)}` : ""}
      </p>

      {/* Filtered list (grouping + windowing land with T10; T09 renders flat) */}
      {filtered.length === 0 ? (
        <div
          data-testid="ledger-empty"
          className="rounded-card border border-hairline bg-card p-card-padding text-center"
        >
          <p className="text-title text-text-primary">No transactions match</p>
          <p className="mt-1 text-body text-text-secondary">
            Try adjusting your search or filters.
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearAll}
              data-testid="ledger-empty-clear"
              className="mt-stack-gap min-h-11 rounded-full bg-accent px-4 text-body text-white"
            >
              Clear filters
            </button>
          ) : null}
        </div>
      ) : (
        <ul data-testid="ledger-list" className="flex flex-col">
          {filtered.map((tx) => {
            const cat = categoryById.get(tx.categoryId);
            return (
              <li
                key={tx.id}
                data-testid="ledger-row"
                data-type={tx.type}
                className={cn(
                  "flex min-h-11 items-center justify-between border-t border-hairline py-2 first:border-t-0",
                  tx.type === "income" && "text-mint"
                )}
              >
                <div className="min-w-0 flex-1">
                  <span className="block truncate text-body text-text-primary">
                    {tx.note ?? cat?.name ?? "Uncategorized"}
                  </span>
                  <span className="block text-body text-text-secondary">
                    {cat?.name ?? "Uncategorized"} · {tx.date}
                    {tx.tags?.length ? ` · ${tx.tags.join(", ")}` : ""}
                  </span>
                </div>
                <span className="ml-3 shrink-0 text-body tabular text-text-primary" data-testid="ledger-row-amount">
                  {tx.type === "expense" ? "-" : tx.type === "income" ? "+" : ""}
                  {formatCents(tx.amountCents, currency)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
