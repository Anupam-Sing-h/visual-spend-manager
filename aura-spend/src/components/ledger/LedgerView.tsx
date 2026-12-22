"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Download, Pencil, ReceiptText, Trash2, X } from "lucide-react";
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
import { categoryIcon } from "@/lib/categoryIcons";
import { SwipeRow } from "./SwipeRow";
import { currentIsoDate } from "@/hooks/useCalendarMatrix";
import {
  formatDayHeader,
  groupTransactionsByDay,
} from "@/utils/ledgerGroups";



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
  // P2-07 S2 (owner revision): boxed filter layout as before; the two
  // dropdowns are custom (button + menu, color dots on categories).
  // One open menu at a time; Escape / outside press shuts it.
  const [openMenu, setOpenMenu] = useState<"type" | "cat" | null>(null);

  const handleEditTx = (id: string) => {
    setOpenRowId(null);
    openTransactionEditor(id, "ledger");
  };

  const handleDeleteTx = (tx: Transaction) => {
    setOpenRowId(null);
    haptics.error();
    void (async () => {
      try {
        // Notice surface first: never delete without an undo surface.
        const { toast } = await import("@/lib/toast");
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

  // An open filter menu shuts on Escape, outside press, or PAGE scroll
  // (its anchor box scrolls away under the sticky strip otherwise).
  // Scrolls INSIDE the menu itself (category list) must NOT shut it: scroll
  // events don't bubble but capture does, so the menu's own scrolling would
  // otherwise unmount it mid-gesture on mobile (2026-10-13 report).
  useEffect(() => {
    if (openMenu === null) return;
    const close = () => setOpenMenu(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    const onPointer = (event: PointerEvent) => {
      const box = (event.target as HTMLElement).closest(
        '[data-testid="ledger-filter-box"]'
      );
      if (!box) close();
    };
    const onScroll = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest?.('[role="listbox"]')) return;
      close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [openMenu]);

  // Slim sticky strip (owner 2026-10-13): chips + summary stick; day
  // headers dock below at the measured strip height. Guarded — jsdom has
  // neither layout nor ResizeObserver, so tests keep today's top-0.
  // Callback-ref state (not a [] effect on stickRef.current): the strip
  // mounts only AFTER the Dexie loading gate resolves, so an effect pinned
  // to first commit would see ref null and never subscribe — headers would
  // then hide behind the opaque strip forever (2026-10-13 review).
  const [stickEl, setStickEl] = useState<HTMLDivElement | null>(null);
  const [stickTop, setStickTop] = useState<number | null>(null);
  useEffect(() => {
    if (stickEl === null || typeof ResizeObserver === "undefined") return;
    const measure = () => setStickTop(stickEl.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stickEl);
    return () => ro.disconnect();
  }, [stickEl]);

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
            className="min-h-11 rounded-full border border-hairline bg-card/60 px-2.5 py-1 text-[12px] font-medium text-text-secondary hover:border-accent hover:text-accent transition-colors shrink-0"
          >
            This Month
          </button>
          <button
            type="button"
            data-testid="preset-last-30"
            onClick={() => handlePresetDate("last-30")}
            className="min-h-11 rounded-full border border-hairline bg-card/60 px-2.5 py-1 text-[12px] font-medium text-text-secondary hover:border-accent hover:text-accent transition-colors shrink-0"
          >
            Last 30 Days
          </button>
          <button
            type="button"
            data-testid="preset-all-time"
            onClick={() => handlePresetDate("all-time")}
            className="min-h-11 rounded-full border border-hairline bg-card/60 px-2.5 py-1 text-[12px] font-medium text-text-secondary hover:border-accent hover:text-accent transition-colors shrink-0"
          >
            All Time
          </button>
        </div>

        {/* P2-07 S2 (owner revision 2026-10-13): boxed filter layout exactly
            as before (screenshot parity); the two dropdowns are custom
            button+menu (native selects gone) with color dots on categories.
            Subtree + deep-link parity preserved. Dates inline as before. */}
        <div
          data-testid="ledger-filter-box"
          className="flex flex-wrap items-center gap-2 rounded-card border border-hairline/70 bg-card/40 p-2"
        >
          <div
            role="group"
            aria-label="Filter by type"
            data-testid="ledger-type-filter"
            className="relative"
          >
            <button
              type="button"
              data-testid="ledger-type-trigger"
              aria-haspopup="listbox"
              aria-expanded={openMenu === "type"}
              onClick={() =>
                setOpenMenu((m) => (m === "type" ? null : "type"))
              }
              className="flex min-h-11 items-center gap-2 rounded-full border border-hairline bg-card px-3 text-[13px] text-text-primary focus:border-accent focus:outline-none"
            >
              <span className="truncate">
                {type === "all"
                  ? "All types"
                  : type === "expense"
                    ? "Expense"
                    : type === "income"
                      ? "Income"
                      : "Transfer"}
              </span>
              <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
            {openMenu === "type" ? (
              <ul
                role="listbox"
                aria-label="Transaction type options"
                className="absolute left-0 top-full z-30 mt-1 min-w-full overflow-hidden rounded-card border border-hairline bg-card shadow-lg"
              >
                {(
                  [
                    { value: "all", label: "All types" },
                    { value: "expense", label: "Expense" },
                    { value: "income", label: "Income" },
                    { value: "transfer", label: "Transfer" },
                  ] as const
                ).map((opt) => (
                  <li key={opt.value} role="option" aria-selected={type === opt.value}>
                    <button
                      type="button"
                      data-testid={`ledger-type-${opt.value}`}
                      onClick={() => {
                        setType(opt.value);
                        setOpenMenu(null);
                      }}
                      className={cn(
                        "flex min-h-11 w-full items-center px-3 text-left text-[13px] transition-colors hover:bg-hairline/40",
                        type === opt.value
                          ? "font-semibold text-accent"
                          : "text-text-primary"
                      )}
                    >
                      {opt.label}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div
            role="group"
            aria-label="Filter by category"
            data-testid="ledger-category-filter"
            className="relative"
          >
            <button
              type="button"
              data-testid="ledger-category-trigger"
              aria-haspopup="listbox"
              aria-expanded={openMenu === "cat"}
              onClick={() => setOpenMenu((m) => (m === "cat" ? null : "cat"))}
              className="flex min-h-11 max-w-[180px] items-center gap-2 rounded-full border border-hairline bg-card px-3 text-[13px] text-text-primary focus:border-accent focus:outline-none"
            >
              {subtreeFilterId !== null ? (
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{
                    backgroundColor:
                      (categories ?? []).find((c) => c.id === subtreeFilterId)
                        ?.colorHex ?? "#8E8E93",
                  }}
                />
              ) : null}
              <span className="truncate">
                {subtreeFilterId !== null
                  ? ((categories ?? []).find((c) => c.id === subtreeFilterId)
                      ?.name ?? "Category")
                  : "All categories"}
              </span>
              <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
            {openMenu === "cat" ? (
              <ul
                role="listbox"
                aria-label="Category options"
                className="absolute left-0 top-full z-30 mt-1 max-h-64 min-w-full overflow-y-auto overscroll-contain rounded-card border border-hairline bg-card shadow-lg"
              >
                <li role="option" aria-selected={subtreeFilterId === null}>
                  <button
                    type="button"
                    data-testid="ledger-cat-all"
                    onClick={() => {
                      setSubtreeFilter(null);
                      setOpenMenu(null);
                    }}
                    className={cn(
                      "flex min-h-11 w-full items-center px-3 text-left text-[13px] transition-colors hover:bg-hairline/40",
                      subtreeFilterId === null
                        ? "font-semibold text-accent"
                        : "text-text-primary"
                    )}
                  >
                    All categories
                  </button>
                </li>
                {(categories ?? []).map((cat) => (
                  <li
                    key={cat.id}
                    role="option"
                    aria-selected={subtreeFilterId === cat.id}
                  >
                    <button
                      type="button"
                      data-testid={`ledger-cat-${cat.id}`}
                      onClick={() => {
                        setSubtreeFilter(
                          subtreeFilterId === cat.id ? null : cat.id
                        );
                        setOpenMenu(null);
                      }}
                      className={cn(
                        "flex min-h-11 w-full items-center gap-2 px-3 text-left text-[13px] transition-colors hover:bg-hairline/40",
                        subtreeFilterId === cat.id
                          ? "font-semibold text-accent"
                          : "text-text-primary"
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: cat.colorHex }}
                      />
                      <span className="truncate">{cat.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="flex items-center gap-1">
            <input
              type="date"
              aria-label="Filter from date"
              value={dateFrom ?? ""}
              onChange={(e) => setDateFrom(e.target.value || null)}
              data-testid="ledger-date-from"
              className="min-h-11 rounded-full border border-hairline bg-card px-2.5 text-[12px] text-text-primary focus:border-accent focus:outline-none"
            />
            <span className="text-text-secondary text-[12px]">→</span>
            <input
              type="date"
              aria-label="Filter to date"
              value={dateTo ?? ""}
              onChange={(e) => setDateTo(e.target.value || null)}
              data-testid="ledger-date-to"
              className="min-h-11 rounded-full border border-hairline bg-card px-2.5 text-[12px] text-text-primary focus:border-accent focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Slim sticky strip (owner 2026-10-13): active-filter chips + the
          N-records summary stick (solid bg, z-20 over the day headers);
          the full search/preset/box block scrolls away. Day headers dock
          below at the measured strip height (see stickTop). */}
      <div
        ref={setStickEl}
        data-testid="ledger-sticky-strip"
        className="sticky top-0 z-20 bg-canvas pb-2 pt-1"
      >
      {hasActiveFilters ? (
        <div
          role="group"
          aria-label="Active filters"
          data-testid="ledger-active-filters"
          className="mb-2 flex flex-wrap items-center gap-2"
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
                className="flex h-11 w-11 items-center justify-center rounded-full"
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
                className="flex h-11 w-11 items-center justify-center rounded-full"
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
                className="flex h-11 w-11 items-center justify-center rounded-full"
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
                className="flex h-11 w-11 items-center justify-center rounded-full"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </span>
          ) : null}
          <button
            type="button"
            onClick={clearAll}
            data-testid="ledger-clear-all"
            className="min-h-11 rounded-full bg-accent px-3 text-body text-on-accent"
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
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-card px-3 text-[13px] font-medium text-accent transition-colors hover:bg-hairline/40 disabled:opacity-40"
        >
          <Download size={14} strokeWidth={1.75} aria-hidden="true" />
          Export
        </button>
      </div>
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
                style={stickTop !== null ? { top: stickTop } : undefined}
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
                  // P2-07 S1: parent lookup is O(1) via the existing map —
                  // no per-row tree walk, gated utils untouched.
                  const parent =
                    cat?.parentId != null
                      ? categoryById.get(cat.parentId)
                      : undefined;
                  const isIncome = tx.type === "income";
                  const leafName = cat?.name ?? "Uncategorized";
                  const parentName = parent?.name;
                  const title =
                    tx.note != null && tx.note.trim() !== ""
                      ? tx.note
                      : leafName;
                  const subParts: string[] = [];
                  if (tx.note != null && tx.note.trim() !== "") {
                    subParts.push(leafName);
                    if (parentName && parentName !== leafName)
                      subParts.push(parentName);
                  } else if (parentName) {
                    subParts.push(parentName);
                  }
                  if (tx.time) subParts.push(tx.time);
                  if (tx.tags?.length) subParts.push(tx.tags.join(", "));
                  const Icon = categoryIcon(cat?.icon);
                  const badgeColor = cat?.colorHex ?? "#8E8E93";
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
                            onClick={() => openTransactionEditor(tx.id, "ledger")}
                            data-testid="ledger-row-button"
                            className="flex min-h-11 w-full flex-1 items-center gap-3 text-left"
                          >
                            <span
                              aria-hidden="true"
                              data-testid="ledger-row-badge"
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                              style={{
                                backgroundColor: `${badgeColor}26`,
                                color: badgeColor,
                              }}
                            >
                              <Icon size={17} strokeWidth={1.5} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="row-title block text-body text-text-primary">
                                {title}
                              </span>
                              {subParts.length > 0 ? (
                                <span className="row-title block text-[12px] text-text-secondary">
                                  {subParts.join(" · ")}
                                </span>
                              ) : null}
                              <span className="sr-only">
                                {tx.date}
                                {tx.time ? ` ${tx.time}` : ""}
                              </span>
                            </span>
                            <span
                              className={cn(
                                "row-amount ml-3 text-body tabular currency-sensitive",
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
    </div>
  );
}
