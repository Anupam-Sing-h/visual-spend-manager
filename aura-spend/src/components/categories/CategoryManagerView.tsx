"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Pencil, Plus, Search, Sparkles, Tags, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useCategoryForest } from "@/hooks/useCategoryTree";
import { useLiveSettings } from "@/services/storage/live";
import { useRepository } from "@/components/providers/StorageProvider";
import type { CategoryTreeItem, UUID } from "@/types/models";
import { budgetProgress, type BudgetBand } from "@/utils/budgetProgress";
import type { SupportedCurrency } from "@/utils/money";
import { Money } from "@/components/common/Money";
import { EmptyState } from "@/components/common/EmptyState";
import {
  CategoryEditDrawer,
  type CategoryEditorTarget,
} from "@/components/drawers/CategoryEditDrawer";
import { DeleteGuardSheet } from "./DeleteGuardSheet";
import { MoveCategorySheet } from "./MoveCategorySheet";
import { LinearTreeGraph } from "@/components/tree/LinearTreeGraph";
import { BudgetBar } from "./BudgetBar";
import { CategoryIconBadge } from "./CategoryIconBadge";
import { FloatingActionButton } from "@/components/navigation/FloatingActionButton";
import { PageHeader } from "@/components/layout/PageHeader";
import { SegmentedTabs } from "@/components/layout/SegmentedTabs";
import { formatMonthLabel } from "@/components/reports/ReportsHome";
import { useAppStore } from "@/stores/useAppStore";
import { shiftYearMonth } from "@/utils/projection";

export type ManagerSegment = "list" | "tree";

const BAND_TEXT_CLASS: Record<BudgetBand, string> = {
  under: "text-[var(--tint-mint-fg)]",
  near: "text-[var(--tint-amber-fg)]",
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
  const currency: SupportedCurrency = settings?.currencyCode ?? "USD";
  // P1-02: summary amounts render through the shared <Money> (auto precision).
  const money = (cents: number) => (
    <Money cents={cents} currency={currency} precision="auto" />
  );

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
      {/* Canonical PageHeader (RC6-01): Title + count chip → full-width
          stepper → view tabs. Same skeleton as Calendar + Reports; the
          rows are intentionally swapped vs. the legacy layout. */}
      <PageHeader
        testId="categories-header"
        title="Categories"
        eyebrow={countsLabel}
        eyebrowTestId="counts-badge"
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
              "flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-card px-3.5 text-body font-medium text-accent shadow-sm transition-[color,background-color,border-color,scale,opacity] duration-200 ease-(--ease-spring) hover:bg-hairline/40 active:scale-(--press-scale) motion-reduce:duration-50 motion-reduce:active:scale-100 motion-reduce:active:opacity-90",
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
              className="flex min-h-9 min-w-11 items-center justify-center rounded-full text-text-secondary transition-colors hover:bg-hairline/40 hover:text-text-primary"
            >
              <ChevronLeft size={15} strokeWidth={1.5} aria-hidden="true" />
            </button>
            <span
              data-testid="categories-month-label"
              className="min-w-24 flex-1 text-center text-body tabular text-text-primary"
            >
              {formatMonthLabel(monthKey)}
            </span>
            <button
              type="button"
              onClick={() => stepMonth(1)}
              aria-label="Next month"
              data-testid="categories-month-next"
              className="flex min-h-9 min-w-11 items-center justify-center rounded-full text-text-secondary transition-colors hover:bg-hairline/40 hover:text-text-primary"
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
            onEditRequest={(id) =>
              setEditorTarget({ editingId: id, initialParentId: null })
            }
            onDeleteRequest={(id) => setDeleteFlowId(id)}
          />
        ) : (
          <div aria-busy="true" className="h-[380px] animate-pulse rounded-card border border-hairline bg-card opacity-60" />
        )
      ) : (
        <>
          <ListSegment
            forest={forest}
            roots={activeRoots}
            searching={searching}
            query={searchQuery.trim()}
            expandedIds={expandedIds}
            onToggle={toggleExpanded}
            money={money}
            onEditNode={(id: UUID) =>
              setEditorTarget({ editingId: id, initialParentId: null })
            }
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
          nodes={forest.roots}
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
  searching: boolean;
  query: string;
  expandedIds: ReadonlySet<string>;
  onToggle: (id: string) => void;
  money: (cents: number) => ReactNode;
  onEditNode: (id: UUID) => void;
  onAddCategory: () => void;
}

function ListSegment({
  forest,
  roots,
  searching,
  query,
  expandedIds,
  onToggle,
  money,
  onEditNode,
  onAddCategory,
}: ListSegmentProps) {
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

  return (
    <section className="flex flex-col gap-stack-gap">
      {roots.map((root) => (
        <ParentCard
          key={root.id}
          node={root}
          forceExpanded={searching}
          expandedIds={expandedIds}
          onToggle={onToggle}
          money={money}
          onEditNode={onEditNode}
        />
      ))}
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
  forceExpanded: boolean;
  expandedIds: ReadonlySet<string>;
  onToggle: (id: string) => void;
  money: (cents: number) => ReactNode;
  onEditNode: (id: UUID) => void;
}

function ParentCard({
  node,
  forceExpanded,
  expandedIds,
  onToggle,
  money,
  onEditNode,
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
        ? <>{money(overCents)} over</>
        : `${progress.percent}% of budget`
      : "No budget set";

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
          <CategoryIconBadge icon={node.icon} colorHex={node.colorHex} size={34} />
          <span className="min-w-0">
            <span className="block truncate text-body font-semibold text-text-primary">
              {node.name}
            </span>
            <span
              className={cn(
                "block text-label uppercase",
                progress.band
                  ? BAND_TEXT_CLASS[progress.band]
                  : "text-text-secondary"
              )}
            >
              {caption}
            </span>
          </span>
        </button>
        <div className="shrink-0 text-right">
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              aria-label={`Edit ${node.name}`}
              data-testid={`edit-${node.name}`}
              onClick={() => onEditNode(node.id)}
              className="flex h-11 w-11 items-center justify-center rounded-full text-text-secondary"
            >
              <Pencil size={16} strokeWidth={1.5} />
            </button>
          </div>
          <div className="text-title tabular text-text-primary">
            {money(node.totalMonthlySpentCents)}
          </div>
          {node.totalBudgetCapCents > 0 && (
            <div className="text-[13px] tabular text-text-secondary">
              / {money(node.totalBudgetCapCents)}
            </div>
          )}
        </div>
      </div>

      <BudgetBar
        spentCents={node.totalMonthlySpentCents}
        capCents={node.totalBudgetCapCents}
        label={node.name}
      />

      {expanded && node.children.length > 0 && (
        <ul id={`subtree-${node.id}`} className="ml-6 flex flex-col">
          {node.children.map((child) => (
            <SubRow
              key={child.id}
              node={child}
              money={money}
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
  onEditNode,
}: {
  node: CategoryTreeItem;
  money: (cents: number) => ReactNode;
  onEditNode: (id: UUID) => void;
}) {
  const own = budgetProgress(
    node.totalMonthlySpentCents,
    node.monthlyBudgetCapCents ?? 0
  );
  const over = own.band === "over";
  const hasCap = (node.monthlyBudgetCapCents ?? 0) > 0;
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
            {over && (
              <span className="rounded-full bg-[var(--tint-coral-bg)] px-2 py-0.5 text-label uppercase text-[var(--tint-coral-fg)]">
                Over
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
                / {money(node.monthlyBudgetCapCents!)}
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
                  over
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
    </li>
  );
}
