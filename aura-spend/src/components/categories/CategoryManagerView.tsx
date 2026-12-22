"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpDown, ChevronLeft, ChevronRight, Pencil, Plus, Search, Sparkles, Tags, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useCategoryForest } from "@/hooks/useCategoryTree";
import { useLiveBudgetForMonth, useLiveSettings } from "@/services/storage/live";
import { useRepository } from "@/components/providers/StorageProvider";
import type { CategoryTreeItem, UUID } from "@/types/models";
import { budgetProgress, fillPercent, type BudgetBand } from "@/utils/budgetProgress";
import type { SupportedCurrency } from "@/utils/money";
import { Money } from "@/components/common/Money";
import { displayCents } from "./displayCents";
import { categoryAttentionRoots, sortRoots, type ListSortKey } from "./categoryList";
import { BudgetPlanSummary } from "./BudgetPlanSummary";
import { CategoryTargetDetails } from "./CategoryTargetDetails";
import { EmptyState } from "@/components/common/EmptyState";
import {
  CategoryEditDrawer,
  type CategoryEditorTarget,
} from "@/components/drawers/CategoryEditDrawer";
import { DeleteGuardSheet } from "./DeleteGuardSheet";
import { MoveCategorySheet } from "./MoveCategorySheet";
import { LinearTreeGraph } from "@/components/tree/LinearTreeGraph";
import { CategoryIconBadge } from "./CategoryIconBadge";
import { FloatingActionButton } from "@/components/navigation/FloatingActionButton";
import { PageHeader } from "@/components/layout/PageHeader";
import { NoticeHost } from "@/components/providers/NoticeHost";
import { SegmentedTabs } from "@/components/layout/SegmentedTabs";
import { formatMonthLabel } from "@/components/reports/ReportsHome";
import { useAppStore } from "@/stores/useAppStore";
import { shiftYearMonth } from "@/utils/projection";

export type ManagerSegment = "list" | "tree";

const BAND_TEXT_CLASS: Record<BudgetBand, string> = {
  under: "text-[var(--tint-mint-fg)]",
  near: "text-[var(--tint-amber-fg)]",
  limit: "text-[var(--tint-coral-fg)]",
  over: "text-[var(--tint-coral-fg)]",
};

/** Search-field exit duration — matches its `duration-[160ms]` class. */
const SEARCH_EXIT_MS = 160;

function currentMonthKey(): string {
  // Post-mount only (ClientOnly boundary above this component) so Date use
  // never reaches prerender/hydration (I06/I07).
  return new Date().toISOString().slice(0, 7);
}

function matches(node: CategoryTreeItem, query: string): boolean {
  return node.name.toLowerCase().includes(query);
}

/** Parents survive filtering when they or any child match; matches stay expanded. */
function filterRoots(
  roots: CategoryTreeItem[],
  query: string
): CategoryTreeItem[] {
  const kept: CategoryTreeItem[] = [];
  for (const root of roots) {
    if (matches(root, query)) {
      kept.push(root);
      continue;
    }
    const children = root.children.filter((c) => matches(c, query));
    if (children.length > 0) kept.push({ ...root, children });
  }
  return kept;
}

/**
 * Screen 7 — Category Manager (S04-T02): flat grouped parent cards with live
 * bottom-up rollup bars, collapsible sub rows, and a List ⇄ Tree segment
 * switch that preserves expansion/search context by keeping both segments in
 * ONE mounted component (no route unmount, I14 spirit).
 */
export function CategoryManagerView() {
  const getRepository = useRepository();
  // Shared month coordinate (same store as Calendar + Reports): stepping here
  // moves every month-scoped surface together; falls back to today pre-hydration.
  const storeMonth = useAppStore((s) => s.activeMonth);
  const setActiveMonth = useAppStore((s) => s.setActiveMonth);
  const monthKey = storeMonth ?? currentMonthKey();
  const [segment, setSegment] = useState<ManagerSegment>("list");
  const [searchQuery, setSearchQuery] = useState("");
  // Collapsible search (RC6-06b): the field lives behind a header icon
  // (Reports-Export position) and expands inline only while searching,
  // freeing a permanent row for the list.
  const [searchOpen, setSearchOpen] = useState(false);
  // CSS-only exit (no AnimatePresence — keeps ~2.5 KB gzip off this
  // route): the field stays mounted, inert, for SEARCH_EXIT_MS while its
  // fade/slide-out transition plays, then unmounts.
  const [searchClosing, setSearchClosing] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    if (!searchClosing) return;
    const timer = setTimeout(() => setSearchClosing(false), SEARCH_EXIT_MS);
    return () => clearTimeout(timer);
  }, [searchClosing]);

  function openSearch(): void {
    setSearchClosing(false);
    setSearchOpen(true);
  }

  function closeSearch(): void {
    setSearchOpen(false);
    setSearchQuery("");
    setSearchClosing(true);
  }
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(new Set());
  const [editorTarget, setEditorTarget] =
    useState<CategoryEditorTarget | null>(null);
  const [deleteFlowId, setDeleteFlowId] = useState<UUID | null>(null);
  const [moveFlowId, setMoveFlowId] = useState<UUID | null>(null);

  const forest = useCategoryForest(monthKey);
  const settings = useLiveSettings();
  const monthBudget = useLiveBudgetForMonth(monthKey);
  const openBudget = useAppStore((s) => s.openOverspend);
  const currency: SupportedCurrency = settings?.currencyCode ?? "USD";
  // P1-02: summary amounts render through the shared <Money>; List batch:
  // whole major units visually, exact cents in sr-only (displayCents).
  const money = (cents: number) => (
    <Money cents={displayCents(cents)} currency={currency} precision="auto" srCents={cents} />
  );
  const router = useRouter();
  const setSubtreeFilter = useAppStore((s) => s.setSubtreeFilter);
  // Parent-only ledger drill (List batch): tap expands, pencil/sub-taps
  // edit — only this icon deep-links, reusing the reports→ledger contract
  // (subtree filter + /ledger) verbatim.
  function openLedgerFor(id: UUID): void {
    setSubtreeFilter(id);
    try {
      router.push("/ledger");
    } catch {
      // jsdom without App Router (tests) — filter state still set.
    }
  }

  const query = searchQuery.trim().toLowerCase();
  const searching = query.length > 0;

  // FR-CAT-03: archived nodes vanish from the working list but stay in the
  // forest (historical reporting intact) and reappear under "Archived".
  const activeRoots = useMemo(() => {
    if (!forest) return [];
    const live = forest.roots
      .filter((r) => !r.isArchived)
      .map((r) => ({
        ...r,
        children: r.children.filter((c) => !c.isArchived),
      }));
    return filterRoots(live, query);
  }, [forest, query]);

  const archivedNodes = useMemo(
    () => (forest ? forest.flat.filter((n) => n.isArchived) : []),
    [forest]
  );

  // P1-09: zero-spend guidance (nodes always exist post-seed, so emptiness
  // means "nothing logged yet", not "nothing built yet").
  const monthSpendCents = useMemo(
    () => activeRoots.reduce((sum, r) => sum + r.totalMonthlySpentCents, 0),
    [activeRoots]
  );
  const openQuickLog = useAppStore((s) => s.openQuickLog);

  function toggleExpanded(id: string): void {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const onTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target?.closest('[data-no-swipe="true"]') ||
      target?.closest('[role="tree"]') ||
      target?.closest('[role="dialog"]') ||
      target?.closest("input") ||
      target?.closest("textarea")
    ) {
      touchStartRef.current = null;
      return;
    }
    touchStartRef.current = {
      x: e.touches[0]!.clientX,
      y: e.touches[0]!.clientY,
    };
  };

  const onTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current || e.changedTouches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target?.closest('[data-no-swipe="true"]') ||
      target?.closest('[role="tree"]') ||
      target?.closest('[role="dialog"]') ||
      target?.closest("input") ||
      target?.closest("textarea")
    ) {
      touchStartRef.current = null;
      return;
    }
    const deltaX = e.changedTouches[0]!.clientX - touchStartRef.current.x;
    const deltaY = e.changedTouches[0]!.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 45) {
      if (deltaX < 0 && segment === "list") {
        setSegment("tree");
      } else if (deltaX > 0 && segment === "tree") {
        setSegment("list");
      }
    }
  };

  const countsLabel = forest
    ? `${forest.roots.length} parents · ${
        forest.flat.length - forest.roots.length
      } subs`
    : "…";

  const stepMonth = (delta: number): void => {
    if (storeMonth === null) return;
    setActiveMonth(shiftYearMonth(storeMonth, delta));
  };

  return (
    <div
      data-testid="manager-root"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onTouchCancel={() => {
        touchStartRef.current = null;
      }}
      className="flex flex-col gap-stack-gap pb-content-clearance"
    >
      {/* P2-11 dense PageHeader (D8 revised): month pill (h1) + search
          share one row → view tabs. Same dense skeleton as Calendar +
          Reports. The counts live in the sticky summary below (row 1 has
          no room for the chip at 390px). */}
      <PageHeader
        testId="categories-header"
        density="dense"
        trailing={
          <button
            type="button"
            data-testid="categories-search-toggle"
            aria-label="Search categories"
            aria-expanded={searchOpen}
            onClick={() => (searchOpen ? closeSearch() : openSearch())}
            // FAB press language (I17): spring-like tap (overshoot easing),
            // opacity-only press under prefers-reduced-motion. CSS, not
            // motion — this route carries no motion runtime.
            className={cn(
              "flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-card px-3.5 text-body font-medium text-accent shadow-sm transition-[color,background-color,border-color,scale,opacity] duration-200 ease-(--ease-spring) hover:bg-hairline/40 active:scale-(--press-scale) motion-reduce:duration-50 motion-reduce:active:scale-100 motion-reduce:active:opacity-90",
              (searchOpen || searching) && "border-accent bg-accent/10"
            )}
          >
            {/* Quarter-turn "activating" cue on the magnifier — same
                spring family as the sliding tab pills; still under
                reduced motion. */}
            <span
              aria-hidden="true"
              data-testid="categories-search-icon"
              className={cn(
                "flex items-center transition-[rotate] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:rotate-0 motion-reduce:transition-none",
                searchOpen && "rotate-90"
              )}
            >
              <Search size={18} strokeWidth={1.5} aria-hidden="true" />
            </span>
            Search
          </button>
        }
        stepper={
          <div className="flex items-center rounded-full border border-hairline bg-card p-1 shadow-sm">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              aria-label="Previous month"
              data-testid="categories-month-prev"
              className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-text-secondary transition-colors hover:bg-hairline/40 hover:text-text-primary"
            >
              <ChevronLeft size={15} strokeWidth={1.5} aria-hidden="true" />
            </button>
            <h1
              data-testid="categories-month-label"
              suppressHydrationWarning
              className="min-w-24 flex-1 select-none text-center text-body tabular text-text-primary"
            >
              {formatMonthLabel(monthKey)}
            </h1>
            <button
              type="button"
              onClick={() => stepMonth(1)}
              aria-label="Next month"
              data-testid="categories-month-next"
              className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-text-secondary transition-colors hover:bg-hairline/40 hover:text-text-primary"
            >
              <ChevronRight size={15} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        }
        tabs={
          <SegmentedTabs<ManagerSegment>
            options={[
              { value: "list", label: "List", testId: "segment-list" },
              { value: "tree", label: "Tree", testId: "segment-tree" },
            ]}
            value={segment}
            onChange={setSegment}
            ariaLabel="Categories view"
            layoutId="category-manager-segment-pill"
          />
        }
      />

      <NoticeHost />

      <section className="rounded-card border border-hairline bg-card p-card-padding" aria-label="Month budget and category targets">
        <button type="button" onClick={() => openBudget(monthKey)} className="min-h-11 text-body font-semibold text-accent">
          {monthBudget && monthBudget.totalBudgetCapCents > 0 ? <>Month budget: {money(monthBudget.totalBudgetCapCents)} · Edit</> : "Set month budget"}
        </button>
        {forest && <BudgetPlanSummary roots={forest.roots} monthCapCents={monthBudget?.totalBudgetCapCents ?? 0} currency={currency} />}
      </section>

      {/* Collapsible search (RC6-06b): expands below the header only while
          searching; Escape collapses and clears. Soft fade/slide entrance
          (@starting-style) and exit (closing state, then unmount) in the
          app's motion language; instant under reduced motion. */}
      {(searchOpen || searchClosing) && (
        <div
          data-testid="categories-search-wrap"
          data-state={searchOpen ? "open" : "closing"}
          inert={!searchOpen}
          className={cn(
            "relative transition-[opacity,translate] duration-[160ms] ease-out starting:-translate-y-1.5 starting:opacity-0 motion-reduce:transition-none",
            !searchOpen && "-translate-y-1.5 opacity-0"
          )}
        >
          <Search
            size={18}
            strokeWidth={1.5}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") closeSearch();
            }}
            placeholder="Search categories…"
            aria-label="Search categories"
            data-testid="search-categories"
            className="h-11 w-full rounded-xl border border-hairline bg-card pl-10 pr-10 text-body text-text-primary placeholder:text-text-secondary focus:border-accent focus:outline-none"
          />
          {searching && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearchQuery("")}
              className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-text-secondary"
            >
              <X size={16} strokeWidth={1.5} />
            </button>
          )}
        </div>
      )}

      {forest !== null && monthSpendCents === 0 && !searching && (
        <EmptyState
          icon={Sparkles}
          title="Categories ready — nothing spent yet"
          body="These starter categories are waiting. Log an expense to watch them light up."
          actionLabel="Log expense"
          onAction={() => openQuickLog()}
          actionTestId="categories-zero-spend-log"
          testId="categories-zero-spend"
        />
      )}

      {segment === "tree" ? (
        forest ? (
          <LinearTreeGraph
            roots={activeRoots}
            currency={currency}
            grandSpentCents={forest.grandSpentCents}
            onEditRequest={(id) => {
              if (forest.byId.get(id)?.systemKey !== undefined) return;
              setEditorTarget({ editingId: id, initialParentId: null });
            }}
            onDeleteRequest={(id) => {
              if (forest.byId.get(id)?.systemKey !== undefined) return;
              setDeleteFlowId(id);
            }}
          />
        ) : (
          <div aria-busy="true" className="h-[380px] animate-pulse rounded-card border border-hairline bg-card opacity-60" />
        )
      ) : (
        <>
          <ListSegment
            forest={forest}
            roots={activeRoots}
            monthSpendCents={monthSpendCents}
            currency={currency}
            countsLabel={countsLabel}
            searching={searching}
            query={searchQuery.trim()}
            expandedIds={expandedIds}
            onToggle={toggleExpanded}
            money={money}
            onEditNode={(id: UUID) => {
              if (forest?.byId.get(id)?.systemKey !== undefined) return;
              setEditorTarget({ editingId: id, initialParentId: null });
            }}
            onLedgerNode={openLedgerFor}
            onAddCategory={() =>
              setEditorTarget({ editingId: null, initialParentId: null })
            }
          />
          {archivedNodes.length > 0 && !searching && (
            <ArchivedSection
              nodes={archivedNodes}
              onRestore={(id) =>
                void (async () => {
                  const repo = await getRepository();
                  await repo.updateCategoryNode(id, { isArchived: false });
                })()
              }
            />
          )}
        </>
      )}

      {editorTarget && forest && (
        <CategoryEditDrawer
          key={`${editorTarget.editingId ?? "new"}-${editorTarget.initialParentId ?? ""}`}
          open
          onClose={() => setEditorTarget(null)}
          target={editorTarget}
          nodes={forest.roots.filter((root) => root.systemKey === undefined)}
          flatNodes={forest.flat}
          onRequestDelete={(n) => {
            setEditorTarget(null);
            setDeleteFlowId(n.id);
          }}
          onRequestMove={(n) => setMoveFlowId(n.id)}
        />
      )}

      {moveFlowId !== null && forest && forest.byId.has(moveFlowId) && (
        <MoveCategorySheet
          key={moveFlowId}
          item={forest.byId.get(moveFlowId)!}
          flatNodes={forest.flat}
          onClose={() => setMoveFlowId(null)}
        />
      )}

      {deleteFlowId !== null && forest && forest.byId.has(deleteFlowId) && (
        <DeleteGuardSheet
          key={deleteFlowId}
          node={forest.byId.get(deleteFlowId)!}
          flatNodes={forest.flat}
          onClose={() => setDeleteFlowId(null)}
          onDeleted={() => {
            setDeleteFlowId(null);
            setExpandedIds((prev) => {
              const next = new Set(prev);
              next.delete(deleteFlowId);
              return next;
            });
          }}
        />
      )}

      {/* Page-owned create FAB — same chrome/position as the calendar FAB. */}
      <FloatingActionButton
        icon={<Plus size={26} strokeWidth={1.75} aria-hidden="true" />}
        label="Add category"
        testId="categories-create-fab"
        onPress={() => setEditorTarget({ editingId: null, initialParentId: null })}
        visible
      />
    </div>
  );
}

function ArchivedSection({
  nodes,
  onRestore,
}: {
  nodes: readonly CategoryTreeItem[];
  onRestore: (id: UUID) => void;
}) {
  return (
    <section
      aria-label="Archived categories"
      data-testid="archived-section"
      className="flex flex-col gap-1 rounded-card border border-hairline bg-card p-card-padding opacity-80"
    >
      <h2 className="text-label uppercase text-text-secondary">
        Archived ({nodes.length})
      </h2>
      {nodes.map((n) => (
        <div
          key={n.id}
          data-testid={`archived-row-${n.name}`}
          className="flex min-h-11 items-center justify-between gap-3"
        >
          <span className="flex min-w-0 items-center gap-3">
            <CategoryIconBadge icon={n.icon} colorHex={n.colorHex} size={26} />
            <span className="truncate text-body text-text-secondary">
              {n.name}
            </span>
          </span>
          <button
            type="button"
            data-testid={`restore-${n.name}`}
            onClick={() => onRestore(n.id)}
            className="min-h-11 px-2 text-body font-medium text-accent"
          >
            Restore
          </button>
        </div>
      ))}
    </section>
  );
}

interface ListSegmentProps {
  forest: ReturnType<typeof useCategoryForest>;
  roots: CategoryTreeItem[];
  monthSpendCents: number;
  currency: SupportedCurrency;
  countsLabel: string;
  searching: boolean;
  query: string;
  expandedIds: ReadonlySet<string>;
  onToggle: (id: string) => void;
  money: (cents: number) => ReactNode;
  onEditNode: (id: UUID) => void;
  onLedgerNode: (id: UUID) => void;
  onAddCategory: () => void;
}

/** Sort cycle order + labels for the compact sort button. */
const SORT_ORDER: readonly ListSortKey[] = ["spend", "budget", "name"];
const SORT_LABELS: Record<ListSortKey, string> = {
  forest: "Added",
  spend: "Spend",
  budget: "% Budget",
  name: "A–Z",
};

function ListSegment({
  forest,
  roots,
  monthSpendCents,
  currency,
  countsLabel,
  searching,
  query,
  expandedIds,
  onToggle,
  money,
  onEditNode,
  onLedgerNode,
  onAddCategory,
}: ListSegmentProps) {
  // List batch: user sort (default spend ↓), CSS-only sublist exits, and
  // the sticky summary line that also homes the sort control.
  const [sortKey, setSortKey] = useState<ListSortKey>("spend");
  const [closingId, setClosingId] = useState<string | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const timer = closeTimer.current;
    return () => {
      if (timer !== null) clearTimeout(timer);
    };
  }, []);

  function handleToggle(id: string): void {
    if (closeTimer.current !== null) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    // Expand (or rescue mid-exit) is instant; collapse rides the exit.
    if (!expandedIds.has(id)) {
      setClosingId(null);
      onToggle(id);
      return;
    }
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      onToggle(id);
      return;
    }
    setClosingId(id);
    closeTimer.current = setTimeout(() => {
      setClosingId(null);
      onToggle(id);
    }, 120);
  }

  const sorted = useMemo(() => sortRoots(roots, sortKey), [roots, sortKey]);
  // "Needs attention" (owner call): over-budget parents pin above the rest
  // outside find-mode; searching keeps today's flat filtered behavior.
  const attention = useMemo(
    () => (searching ? [] : categoryAttentionRoots(sorted)),
    [sorted, searching]
  );
  const attentionIds = useMemo(
    () => new Set(attention.map((r) => r.id)),
    [attention]
  );
  // Total overage across the visible scope (owner call: the sticky shows
  // "over by" money, not just a count — minimal, one suffix).
  const overTotalCents = useMemo(
    () =>
      roots.reduce((sum, r) => {
        const p = budgetProgress(
          r.totalMonthlySpentCents,
          r.totalBudgetCapCents
        );
        return (
          sum +
          (p.band === "over"
            ? r.totalMonthlySpentCents - r.totalBudgetCapCents
            : 0)
        );
      }, 0),
    [roots]
  );
  const rest = useMemo(
    () => sorted.filter((r) => !attentionIds.has(r.id)),
    [sorted, attentionIds]
  );

  if (!forest) {
    return (
      <div aria-busy="true" className="flex flex-col gap-stack-gap">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-card border border-hairline bg-card opacity-60"
          />
        ))}
      </div>
    );
  }

  if (roots.length === 0) {
    return searching ? (
      <EmptyBlock
        testId="search-empty"
        title="No matches"
        body={`Nothing matches “${query}” — try a different name.`}
      />
    ) : (
      <EmptyBlock
        testId="empty-state"
        icon
        title="No categories yet"
        body="Create your first parent category to start organizing spending."
        action={
          <button
            type="button"
            data-testid="empty-create-category-btn"
            onClick={onAddCategory}
            className="mt-2 flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2.5 text-body font-semibold text-on-accent shadow-md transition-all active:scale-(--press-scale)"
          >
            <Plus size={16} strokeWidth={2} />
            Create Category
          </button>
        }
      />
    );
  }

  const renderCard = (root: CategoryTreeItem) => (
    <ParentCard
      key={root.id}
      node={root}
      currency={currency}
      forceExpanded={searching}
      expandedIds={expandedIds}
      closing={closingId === root.id}
      onToggle={handleToggle}
      money={money}
      onEditNode={onEditNode}
      onLedgerNode={onLedgerNode}
    />
  );

  return (
    <section className="flex flex-col gap-stack-gap">
      <div
        data-testid="list-summary"
        className="sticky top-0 z-10 -mx-1 bg-canvas px-1 py-1"
      >
        <div className="flex items-center justify-between gap-2">
          {/* Month lives in the dense header above — the summary stacks the
              money line over the taxonomy counts (moved from the header
              chip: chip + search overflow row 1 at 390px). */}
          <div className="min-w-0">
            <p className="truncate text-[11px] uppercase tabular tracking-wider text-text-secondary">
              <Money
                cents={displayCents(monthSpendCents)}
                currency={currency}
                precision="auto"
                srCents={monthSpendCents}
              />{" "}
              spent
              {overTotalCents > 0 && (
                <>
                  {" "}·{" "}
                  <Money
                    cents={displayCents(overTotalCents)}
                    currency={currency}
                    precision="auto"
                    srCents={overTotalCents}
                  />{" "}
                   over root targets
                </>
              )}
            </p>
            <p
              data-testid="counts-badge"
              className="truncate text-[11px] uppercase tabular tracking-wider text-text-secondary"
            >
              {countsLabel}
            </p>
          </div>
          <button
            type="button"
            data-testid="list-sort"
            aria-label={`Sort categories, current: ${SORT_LABELS[sortKey]}. Activate to change.`}
            title={`Sort: ${SORT_LABELS[sortKey]}`}
            onClick={() =>
              setSortKey(
                (prev) =>
                  SORT_ORDER[(SORT_ORDER.indexOf(prev) + 1) % SORT_ORDER.length]!
              )
            }
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-card px-3 text-body text-text-secondary transition-colors hover:text-text-primary"
          >
            <ArrowUpDown size={14} strokeWidth={1.5} aria-hidden="true" />
            {SORT_LABELS[sortKey]}
          </button>
        </div>
      </div>
      {attention.length > 0 && (
        <section aria-label="Needs attention" data-testid="attention-section">
          <h2 className="mb-2 text-label uppercase text-coral">
            Needs attention
          </h2>
          <div className="flex flex-col gap-stack-gap">
            {attention.map(renderCard)}
          </div>
        </section>
      )}
      {attention.length > 0 && rest.length > 0 && (
        <h2 className="text-label uppercase text-text-secondary">
          All categories
        </h2>
      )}
      {rest.map(renderCard)}
    </section>
  );
}

function EmptyBlock({
  testId,
  title,
  body,
  icon = false,
  action,
}: {
  testId: string;
  title: string;
  body: string;
  icon?: boolean;
  action?: React.ReactNode;
}) {
  return (
    <div
      data-testid={testId}
      className="flex flex-col items-center gap-2 rounded-card border border-hairline bg-card px-6 py-12 text-center"
    >
      {icon && (
        <Tags size={40} strokeWidth={1} aria-hidden="true" className="text-text-secondary" />
      )}
      <p className="text-title text-text-primary">{title}</p>
      <p className="max-w-xs text-body text-text-secondary">{body}</p>
      {action}
    </div>
  );
}

interface ParentCardProps {
  node: CategoryTreeItem;
  currency: SupportedCurrency;
  forceExpanded: boolean;
  expandedIds: ReadonlySet<string>;
  /** True while the sublist rides its CSS closing exit. */
  closing: boolean;
  onToggle: (id: string) => void;
  money: (cents: number) => ReactNode;
  onEditNode: (id: UUID) => void;
  onLedgerNode: (id: UUID) => void;
}

function ParentCard({
  node,
  currency,
  forceExpanded,
  expandedIds,
  closing,
  onToggle,
  money,
  onEditNode,
  onLedgerNode,
}: ParentCardProps) {
  const expanded = forceExpanded || expandedIds.has(node.id);
  const progress = budgetProgress(
    node.totalMonthlySpentCents,
    node.totalBudgetCapCents
  );
  // P0-05: over budget says by how much ("₹46,274 over"), not "678%".
  const overCents = node.totalMonthlySpentCents - node.totalBudgetCapCents;
  const caption =
    progress.band !== null && progress.percent !== null
      ? node.totalBudgetCapCents > 0 && overCents > 0
        ? <>{money(overCents)} over category target</>
        : progress.band === "limit" ? "At limit" : `${progress.percent}% of target`
      : "Uncapped";
  // List batch: the ring owns budget health (bar removed — same trade as
  // the tree cards), so the caption line carries amounts + count freely.
  const ringFill = progress.percent === null ? 0 : fillPercent(progress);
  const ringColor =
    progress.band === "over" || progress.band === "limit"
      ? "var(--tint-coral-fg)"
      : progress.band === "near"
        ? "var(--tint-amber-fg)"
        : "var(--tint-mint-fg)";

  return (
    <article
      data-testid={`parent-card-${node.name}`}
      className="flex flex-col gap-2.5 rounded-card border border-hairline bg-card px-4 py-3"
    >
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => onToggle(node.id)}
          aria-expanded={expanded}
          aria-controls={`subtree-${node.id}`}
          data-testid={`toggle-${node.name}`}
          className="-m-2 flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl p-2 text-left"
        >
          {progress.band !== null ? (
            <span
              aria-hidden="true"
              data-band={progress.band}
              data-testid={`list-ring-${node.name}`}
              className="relative shrink-0"
              style={{ width: 40, height: 40 }}
            >
              <span
                aria-hidden="true"
                className="absolute rounded-full"
                style={{
                  inset: 0,
                  background: `conic-gradient(${ringColor} ${ringFill}%, transparent ${ringFill}%)`,
                }}
              />
              <span className="absolute flex items-center justify-center rounded-full bg-card" style={{ inset: 3 }}>
                <CategoryIconBadge icon={node.icon} colorHex={node.colorHex} size={28} />
              </span>
            </span>
          ) : (
            <CategoryIconBadge icon={node.icon} colorHex={node.colorHex} size={34} />
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-body font-semibold text-text-primary">
              {node.name}
            </span>
            <span
              className={cn(
                "block truncate text-label uppercase",
                progress.band
                  ? BAND_TEXT_CLASS[progress.band]
                  : "text-text-secondary"
              )}
            >
              {caption}
            </span>
          </span>
        </button>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label={`View ${node.name} transactions in ledger`}
            data-testid={`ledger-${node.name}`}
            onClick={() => onLedgerNode(node.id)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-text-secondary"
          >
            <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
          {node.systemKey === undefined && (
            <button
              type="button"
              aria-label={`Edit ${node.name}`}
              data-testid={`edit-${node.name}`}
              onClick={() => onEditNode(node.id)}
              className="flex h-11 w-11 items-center justify-center rounded-full text-text-secondary"
            >
              <Pencil size={16} strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>
      {/* Facts row (owner call, minimal symmetry): count pill left-aligned
          under the name, amounts right — one shared line. */}
      <div className="flex items-center justify-between gap-3">
        <span>
          {node.children.length > 0 && (
            <span
              data-testid={`list-count-${node.name}`}
              className="chip-hairline rounded-full bg-hairline px-1.5 py-px text-[11px] tabular text-text-secondary"
            >
              {node.children.length} sub
            </span>
          )}
        </span>
        <div className="text-title tabular text-text-primary">
          {money(node.totalMonthlySpentCents)}
          {node.totalBudgetCapCents > 0 && (
            <span className="text-[13px] tabular text-text-secondary">
              {" "}/ {money(node.totalBudgetCapCents)}
            </span>
          )}
        </div>
      </div>

      <CategoryTargetDetails node={node} currency={currency} />
      {(expanded || closing) && node.children.length > 0 && (
        <ul
          id={`subtree-${node.id}`}
          data-state={closing ? "closing" : "open"}
          inert={closing || undefined}
          className="ml-6 flex flex-col"
        >
          {node.children.map((child) => (
            <SubRow
              key={child.id}
              node={child}
              money={money}
              currency={currency}
              onEditNode={onEditNode}
            />
          ))}
        </ul>
      )}
    </article>
  );
}

function SubRow({
  node,
  money,
  currency,
  onEditNode,
}: {
  node: CategoryTreeItem;
  money: (cents: number) => ReactNode;
  currency: SupportedCurrency;
  onEditNode: (id: UUID) => void;
}) {
  const own = budgetProgress(
    node.totalMonthlySpentCents,
    node.totalBudgetCapCents
  );
  const over = own.band === "over";
  const hasCap = node.totalBudgetCapCents > 0;
  return (
    <li>
      <button
        type="button"
        data-testid={`sub-row-${node.name}`}
        onClick={() => onEditNode(node.id)}
        className="flex min-h-11 w-full flex-col justify-center gap-1 border-b border-hairline py-2 text-left last:border-b-0"
      >
        <div className="flex w-full items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-3">
            <CategoryIconBadge
              icon={node.icon}
              colorHex={node.colorHex}
              size={26}
            />
            <span className="truncate text-body text-text-primary">
              {node.name}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            {(over || own.band === "limit") && (
              <span className="rounded-full bg-[var(--tint-coral-bg)] px-2 py-0.5 text-label uppercase text-[var(--tint-coral-fg)]">
                {over ? "Over target" : "At limit"}
              </span>
            )}
            <span
              className={cn(
                "text-body font-medium tabular",
                over
                  ? "text-[var(--tint-coral-fg)]"
                  : "text-text-primary"
              )}
            >
              {money(node.totalMonthlySpentCents)}
            </span>
            {hasCap && (
              <span className="text-[12px] tabular text-text-secondary">
                / {money(node.totalBudgetCapCents)}
              </span>
            )}
          </span>
        </div>
        {hasCap && own.percent !== null && (
          <div className="ml-9 mr-1 flex items-center gap-2">
            <div
              className="h-1 flex-1 overflow-hidden rounded-full bg-hairline"
              data-overflow={own.percent > 100 ? "true" : "false"}
            >
              {/* P2-05: mounts from 0 (scaleX); the track caps at 100% and
                  the nub beside it marks the spill (percent text stays
                  truthful). */}
              <div
                className={cn(
                  "chart-fill-x h-full rounded-full transition-all",
                  over || own.band === "limit"
                    ? "bg-[var(--tint-coral-fg)]"
                    : own.band === "near"
                    ? "bg-[var(--tint-amber-fg)]"
                    : "bg-[var(--tint-mint-fg)]"
                )}
                style={{ width: `${Math.min(100, Math.max(2, own.percent))}%` }}
              />
            </div>
            {own.percent > 100 && (
              <span
                aria-hidden="true"
                className="h-2 w-1 shrink-0 rounded-full bg-[var(--tint-coral-fg)]"
              />
            )}
            <span className="text-[10px] tabular font-medium text-text-secondary">
              {own.percent}%
            </span>
          </div>
        )}
      </button>
      <CategoryTargetDetails node={node} currency={currency} />
      {node.children.length > 0 && <ul className="ml-4">{node.children.filter((child) => !child.isArchived).map((child) => <SubRow key={child.id} node={child} money={money} currency={currency} onEditNode={onEditNode} />)}</ul>}
    </li>
  );
}
