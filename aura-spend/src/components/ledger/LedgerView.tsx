"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Download, Pencil, ReceiptText, Trash2, X } from "lucide-react";
import {
  useLiveAllTransactions,
  useLiveCategories,
  useLiveSettings,
} from "@/services/storage/live";
import { useAppStore } from "@/stores/useAppStore";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useHapticFeedback } from "@/hooks/useHapticFeedback";
import { useRepository } from "@/components/providers/StorageProvider";
import { deleteWithUndo } from "@/lib/deleteWithUndo";
import type { CategoryNode, Transaction } from "@/types/models";
import {
  filterLedgerTransactions,
  type LedgerFilters,
} from "@/utils/ledgerQuery";
import { openPrintReport } from "@/services/export/printReport";
import { type SupportedCurrency } from "@/utils/money";
import { Money } from "@/components/common/Money";
import { EmptyState } from "@/components/common/EmptyState";
import { cn } from "@/lib/cn";
import { SwipeRow } from "./SwipeRow";
import { currentIsoDate } from "@/hooks/useCalendarMatrix";
import {
  formatDayHeader,
  groupTransactionsByDay,
} from "@/utils/ledgerGroups";

const TransactionEditSheet = dynamic(
  () => import("@/components/drawers/TransactionEditSheet").then((m) => m.TransactionEditSheet),
  { ssr: false }
);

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

  const openTransactionEditor = useAppStore((s) => s.openTransactionEditor);
  const openQuickLog = useAppStore((s) => s.openQuickLog);
  const [todayIso] = useState(() => currentIsoDate());
  const getRepository = useRepository();
  const haptics = useHapticFeedback();

  // P2-02: one swipe-open row per list. Closed on filter change, scroll
  // and Escape; the tap → editor path stays the keyboard/AT route.
  const [openRowId, setOpenRowId] = useState<string | null>(null);

  const handleEditTx = (id: string) => {
    setOpenRowId(null);
    openTransactionEditor(id);
  };

  const handleDeleteTx = (tx: Transaction) => {
    setOpenRowId(null);
    haptics.error();
    void (async () => {
      try {
        // Sonner first: never delete without an undo surface to report on.
        const { toast } = await import("sonner");
        const repository = await getRepository();
        deleteWithUndo(repository, tx, { toast });
      } catch {
        // Offline chunk load — no toast surface, so no delete either.
      }
    })();
  };

  // T10 — grouped renderer reuses the S03-T06 exact-sum fold (I01) via
  // groupTransactionsByDay; windowing keeps the DOM bounded.
  const dayGroups = useMemo(() => {
    if (!filtered) return null;
    return groupTransactionsByDay(filtered);
  }, [filtered]);

  const [visibleGroupCount, setVisibleGroupCount] = useState(10);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // Reset window when the filtered set changes (e.g., new search).
  useEffect(() => {
    setVisibleGroupCount(10);
    setOpenRowId(null);
  }, [filtered?.length]);

  // An open swipe row shuts on scroll or Escape.
  useEffect(() => {
    if (openRowId === null) return;
    const close = () => setOpenRowId(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
    };
  }, [openRowId]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !dayGroups) return;
    if (visibleGroupCount >= dayGroups.length) return;
    // jsdom has no layout — IntersectionObserver is a no-op there, but the
    // real browser upgrades the sentinel to load more groups on scroll.
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleGroupCount((c) => Math.min(dayGroups.length, c + 10));
        }
      },
      { rootMargin: "200px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [dayGroups, visibleGroupCount]);

  const visibleGroups = dayGroups ? dayGroups.slice(0, visibleGroupCount) : null;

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

  // Export opens the month-anchored print statement — the SAME pipeline as
  // the Reports Export button (print route renders any month client-side).
  // The anchor prefers the active date filter so the printed month matches
  // what the user is looking at; falls back to today. openPrintReport is a
  // tiny static import (window.open wrapper) — papaparse never enters this
  // route's graph, which is why the ledger budget holds.
  const handleExportPdf = () => {
    if (!filtered || filtered.length === 0) return;
    const anchor = dateFrom ?? dateTo ?? todayIso;
    openPrintReport(anchor.slice(0, 7), {
      q: debouncedQuery.trim() || undefined,
      type,
      cat: subtreeFilterId ?? undefined,
      from: dateFrom ?? undefined,
      to: dateTo ?? undefined,
    });
  };

  const handlePresetDate = (preset: "this-month" | "last-30" | "all-time") => {
    if (preset === "all-time") {
      setDateFrom(null);
      setDateTo(null);
    } else if (preset === "this-month") {
      const ym = todayIso.slice(0, 7);
      const [y, m] = ym.split("-").map(Number);
      const lastDay = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
      setDateFrom(`${ym}-01`);
      setDateTo(`${ym}-${String(lastDay).padStart(2, "0")}`);
    } else if (preset === "last-30") {
      const now = new Date(`${todayIso}T12:00:00Z`);
      const past = new Date(now.getTime() - 30 * 86400000);
      setDateFrom(past.toISOString().slice(0, 10));
      setDateTo(todayIso);
    }
  };

  if (filtered === null || dayGroups === null || visibleGroups === null) {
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
      <div className="flex flex-col gap-2.5">
        <input
          type="search"
          placeholder="Search notes, categories, tags"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search transactions"
          data-testid="ledger-search"
          className="min-h-11 rounded-card border border-hairline bg-card px-3 text-body text-text-primary placeholder:text-text-secondary focus:border-accent focus:outline-none"
        />

        {/* Quick Date Presets */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <span className="text-[11px] font-semibold uppercase text-text-secondary mr-1 shrink-0">
            Presets:
          </span>
          <button
            type="button"
            data-testid="preset-this-month"
            onClick={() => handlePresetDate("this-month")}
            className="rounded-full border border-hairline bg-card/60 px-2.5 py-1 text-[12px] font-medium text-text-secondary hover:border-accent hover:text-accent transition-colors shrink-0"
          >
            This Month
          </button>
          <button
            type="button"
            data-testid="preset-last-30"
            onClick={() => handlePresetDate("last-30")}
            className="rounded-full border border-hairline bg-card/60 px-2.5 py-1 text-[12px] font-medium text-text-secondary hover:border-accent hover:text-accent transition-colors shrink-0"
          >
            Last 30 Days
          </button>
          <button
            type="button"
            data-testid="preset-all-time"
            onClick={() => handlePresetDate("all-time")}
            className="rounded-full border border-hairline bg-card/60 px-2.5 py-1 text-[12px] font-medium text-text-secondary hover:border-accent hover:text-accent transition-colors shrink-0"
          >
            All Time
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-card border border-hairline/70 bg-card/40 p-2">
          <select
            aria-label="Filter by type"
            value={type}
            onChange={(e) => setType(e.target.value as LedgerFilters["type"])}
            data-testid="ledger-type-filter"
            className="min-h-9 rounded-full border border-hairline bg-card px-3 text-[13px] text-text-primary focus:border-accent focus:outline-none"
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
            className="min-h-9 max-w-[180px] truncate rounded-full border border-hairline bg-card px-3 text-[13px] text-text-primary focus:border-accent focus:outline-none"
          >
            <option value="">All categories</option>
            {(categories ?? []).map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1">
            <input
              type="date"
              aria-label="Filter from date"
              value={dateFrom ?? ""}
              onChange={(e) => setDateFrom(e.target.value || null)}
              data-testid="ledger-date-from"
              className="min-h-9 rounded-full border border-hairline bg-card px-2.5 text-[12px] text-text-primary focus:border-accent focus:outline-none"
            />
            <span className="text-text-secondary text-[12px]">→</span>
            <input
              type="date"
              aria-label="Filter to date"
              value={dateTo ?? ""}
              onChange={(e) => setDateTo(e.target.value || null)}
              data-testid="ledger-date-to"
              className="min-h-9 rounded-full border border-hairline bg-card px-2.5 text-[12px] text-text-primary focus:border-accent focus:outline-none"
            />
          </div>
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
            className="min-h-8 rounded-full bg-accent px-3 text-body text-on-accent"
          >
            Clear all
          </button>
        </div>
      ) : null}

      {/* Record summary (reuses S03-T06 exact-sum discipline for cross-check) */}
      <div className="flex items-center justify-between gap-2">
        <p className="text-body tabular currency-sensitive text-text-secondary" data-testid="ledger-summary">
          {filtered.length} {filtered.length === 1 ? "record" : "records"}
          {filtered.length > 0 ? (
            <span>
              {" · "}
              <Money
                cents={filtered.reduce((s, tx) => s + tx.amountCents, 0)}
                currency={currency}
                precision="exact"
              />
            </span>
          ) : null}
        </p>
        <button
          type="button"
          data-testid="ledger-export-button"
          onClick={handleExportPdf}
          disabled={filtered.length === 0}
          aria-label="Export filtered view as PDF"
          className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-card px-3 text-[13px] font-medium text-accent transition-colors hover:bg-hairline/40 disabled:opacity-40"
        >
          <Download size={14} strokeWidth={1.75} aria-hidden="true" />
          Export
        </button>
      </div>

      {/* Grouped, sticky-header, windowed list (T10) */}
      {filtered.length === 0 ? (
        (allTransactions ?? []).length === 0 && !hasActiveFilters ? (
          <EmptyState
            icon={ReceiptText}
            title="No expenses yet"
            body="Your ledger is empty — log your first expense to get started."
            actionLabel="Log expense"
            onAction={() => openQuickLog()}
            actionTestId="ledger-empty-first"
            testId="ledger-empty-fresh"
          />
        ) : (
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
              className="mt-stack-gap min-h-11 rounded-full bg-accent px-4 text-body text-on-accent"
            >
              Clear filters
            </button>
          ) : null}
        </div>
        )
      ) : (
        <div data-testid="ledger-list" className="flex flex-col">
          {visibleGroups.map((group) => (
            <section key={group.isoDate} data-testid="ledger-day-group">
              <div
                data-testid="ledger-day-header"
                className="sticky top-0 z-10 flex items-center justify-between border-b border-hairline bg-card px-2 py-1"
              >
                <span className="text-label uppercase text-text-secondary">
                  {formatDayHeader(group.isoDate, todayIso)}
                </span>
                <span className="text-body tabular currency-sensitive text-text-primary" data-testid="ledger-day-total">
                  <Money cents={group.totalCents} currency={currency} precision="exact" />
                </span>
              </div>
              <ul>
                {group.transactions.map((tx) => {
                  const cat = categoryById.get(tx.categoryId);
                  const isIncome = tx.type === "income";
                  return (
                    <li
                      key={tx.id}
                      data-testid={isIncome ? "ledger-row-income" : "ledger-row"}
                      data-type={tx.type}
                      className={cn(
                        "border-t border-hairline py-2 first:border-t-0"
                      )}
                    >
                      <SwipeRow
                        rowId={tx.id}
                        openRowId={openRowId}
                        onOpenChange={setOpenRowId}
                        onReveal={() => haptics.tap()}
                        leadingAction={
                          <button
                            type="button"
                            data-testid="swipe-action-edit"
                            aria-label="Edit transaction"
                            onClick={() => handleEditTx(tx.id)}
                            className="flex min-h-11 w-20 shrink-0 items-center justify-center gap-1.5 bg-accent-soft text-body font-medium text-accent-ink"
                          >
                            <Pencil size={16} strokeWidth={1.5} aria-hidden="true" />
                            Edit
                          </button>
                        }
                        trailingAction={
                          <button
                            type="button"
                            data-testid="swipe-action-delete"
                            aria-label="Delete transaction"
                            onClick={() => void handleDeleteTx(tx)}
                            className="flex min-h-11 w-20 shrink-0 items-center justify-center gap-1.5 bg-coral/15 text-body font-medium text-coral"
                          >
                            <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
                            Delete
                          </button>
                        }
                      >
                        <div
                          className="bg-canvas"
                          style={
                            isIncome
                              ? {
                                  backgroundColor:
                                    "color-mix(in srgb, var(--color-mint) 5%, var(--color-canvas))",
                                }
                              : undefined
                          }
                        >
                          <button
                            type="button"
                            onClick={() => openTransactionEditor(tx.id)}
                            data-testid="ledger-row-button"
                            className="flex min-h-11 w-full flex-1 items-center justify-between text-left"
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-body text-text-primary">
                                {tx.note ?? cat?.name ?? "Uncategorized"}
                              </span>
                              <span className="block text-body text-text-secondary">
                                {cat?.name ?? "Uncategorized"} · {tx.date}
                                {tx.tags?.length ? ` · ${tx.tags.join(", ")}` : ""}
                              </span>
                            </span>
                            <span
                              className={cn(
                                "ml-3 shrink-0 text-body tabular currency-sensitive",
                                isIncome ? "text-mint" : "text-text-primary"
                              )}
                              data-testid="ledger-row-amount"
                            >
                              {tx.type === "expense" ? "−" : tx.type === "income" ? "+" : ""}
                              <Money cents={tx.amountCents} currency={currency} precision="exact" />
                            </span>
                          </button>
                        </div>
                      </SwipeRow>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {visibleGroupCount < dayGroups.length ? (
            <div ref={sentinelRef} data-testid="ledger-sentinel" aria-hidden="true" className="h-1" />
          ) : null}
        </div>
      )}
      <TransactionEditSheet />
    </div>
  );
}
