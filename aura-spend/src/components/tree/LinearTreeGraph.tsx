"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { Maximize2, Minus, Plus } from "lucide-react";
import type { SupportedCurrency } from "@/utils/money";
import type { CategoryTreeItem, UUID } from "@/types/models";
import { computeTreeLayout } from "./layout";
import { BranchConnector } from "./BranchConnector";
import { TreeNodeRow } from "./TreeNodeRow";
import { NodeInspectorSheet } from "./NodeInspectorSheet";

interface LinearTreeGraphProps {
  roots: readonly CategoryTreeItem[];
  currency: SupportedCurrency;
  /** Month total for the "% of monthly spend" accessible names. */
  grandSpentCents: number;
  onEditRequest?: (id: UUID) => void;
  onDeleteRequest?: (id: UUID) => void;
}

const ZOOM_STEPS = [0.75, 1, 1.25] as const;

/**
 * Smallest automatic fit-to-width scale. At 0.5 a 44pt hit zone spans 88
 * layout px — still inside the 90px row pitch, so neighbouring nodes'
 * enlarged targets never overlap. Wider forests pan rather than shrink.
 */
export const MIN_FIT_SCALE = 0.5;

/**
 * Screen 8 — spatial horizontal-tree canvas (S04-T05): flat node cards over
 * an SVG bezier layer, drag-to-pan, zoom steps, tap-to-inspect Liquid Glass
 * drawer. Depths march rightward (parents left, children right) so portrait
 * phones grow along the natural vertical axis; expand/collapse animates via
 * transform/opacity only and honors prefers-reduced-motion (I17); the
 * component lives behind the categories route so its cost never enters
 * other bundles (I21).
 *
 * Expansion model: folded-first — every branch starts COLLAPSED (product
 * direction: calm parent column on entry); `collapsed` holds the ids whose
 * subtrees are folded away, and Reset refolds everything.
 */
export function LinearTreeGraph({
  roots,
  currency,
  grandSpentCents,
  onEditRequest,
  onDeleteRequest,
}: LinearTreeGraphProps) {
  const reduceMotion = useReducedMotion();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  // Folded-first (product direction): branches start collapsed so the
  // initial view is one calm parent column — never the 25-node wall.
  // Auto-applies once per mount when the first live roots land (roots
  // arrive async); later user toggles are never overridden. Layout effect,
  // not a passive one: the fold commits BEFORE the browser paints, so the
  // unfolded forest never flashes for a frame on entry.
  const autoFoldedRef = useRef(false);
  const parentIdsKey = useMemo(
    () => collectParentIds(roots).sort().join(","),
    [roots]
  );
  useLayoutEffect(() => {
    if (!autoFoldedRef.current && parentIdsKey !== "") {
      autoFoldedRef.current = true;
      setCollapsed(new Set(parentIdsKey.split(",")));
    }
  }, [parentIdsKey]);
  const [selectedId, setSelectedId] = useState<UUID | null>(null);
  const [zoomIndex, setZoomIndex] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const panRef = useRef<HTMLDivElement>(null);
  const dragState = useRef<{
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
  } | null>(null);

  const visibleRoots = useMemo(
    () => pruneCollapsed(roots, collapsed),
    [roots, collapsed]
  );
  const layout = useMemo(() => computeTreeLayout(visibleRoots), [visibleRoots]);

  // Inspector reads the UNPRUNED forest: folding is a canvas concern, so
  // a collapsed parent still reveals its children + rollups here.
  const selected =
    selectedId !== null ? findIn(roots, selectedId) : null;

  // Ancestor chain of the selection (selected + every parent up to its
  // root): the whole lineage glows accent so the eye can trace a deep
  // pick back to its parent at a glance. Siblings stay hairline.
  const lineage = useMemo(
    () => (selectedId === null ? null : collectLineage(roots, selectedId)),
    [roots, selectedId]
  );

  // The canvas hugs short forests (380 floor) and grows with tall ones up
  // to 520, so a typical folded-first parent column needs no panning at
  // all; beyond that the overflow pans vertically — the natural phone
  // axis. Bounded deliberately: header, tabs and FAB stay in reach.
  const canvasHeight = Math.min(520, Math.max(380, layout.height || 380));

  // Fit-to-width: 1× always shows both columns fully on any phone, so
  // children are never clipped behind the canvas edge and nobody needs
  // the zoom-out button just to see them. The ± steps multiply around
  // the fit; measured once per resize, 1 in tests (no ResizeObserver).
  const canvasRef = useRef<HTMLDivElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(0);
  useEffect(() => {
    const el = canvasRef.current;
    if (el === null || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry !== undefined) setCanvasWidth(entry.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Floored at MIN_FIT_SCALE: below it the ≥44pt hit zones TreeNodeRow
  // projects (44px / --tree-scale) would overlap the next row's node
  // (row pitch NODE_H + H_GAP = 90 layout px), so deeper forests pan instead.
  const fitScale =
    canvasWidth > 0 && layout.width > 0
      ? Math.max(MIN_FIT_SCALE, Math.min(1, (canvasWidth - 8) / layout.width))
      : 1;
  const renderScale = ZOOM_STEPS[zoomIndex] * fitScale;

  function toggle(id: string): void {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function onPointerDown(e: React.PointerEvent): void {
    if ((e.target as HTMLElement).closest("button")) return;
    dragState.current = {
      startX: e.clientX,
      startY: e.clientY,
      baseX: pan.x,
      baseY: pan.y,
    };
    panRef.current?.setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent): void {
    const d = dragState.current;
    if (!d) return;
    setPan({
      x: d.baseX + (e.clientX - d.startX),
      y: d.baseY + (e.clientY - d.startY),
    });
  }

  function endDrag(): void {
    dragState.current = null;
  }

  return (
    <div className="flex flex-col gap-2">
      {/* Counts live in the PageHeader chip — no duplicate stats line here. */}
      <div className="flex items-center justify-end">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Zoom out"
            data-testid="zoom-out"
            disabled={zoomIndex === 0}
            onClick={() => setZoomIndex((i) => Math.max(0, i - 1))}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-hairline bg-card text-text-primary disabled:opacity-40"
          >
            <Minus size={16} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            aria-label="Reset view"
            data-testid="zoom-reset"
            onClick={() => {
              setZoomIndex(1);
              setPan({ x: 0, y: 0 });
              setCollapsed(new Set(collectParentIds(roots)));
            }}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-hairline bg-card text-text-primary"
          >
            <Maximize2 size={15} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            data-testid="zoom-in"
            disabled={zoomIndex === ZOOM_STEPS.length - 1}
            onClick={() =>
              setZoomIndex((i) => Math.min(ZOOM_STEPS.length - 1, i + 1))
            }
            className="flex h-11 w-11 items-center justify-center rounded-full border border-hairline bg-card text-text-primary disabled:opacity-40"
          >
            <Plus size={16} strokeWidth={1.5} />
          </button>
        </div>
      </div>

      <div
        ref={canvasRef}
        data-testid="tree-canvas"
        data-no-swipe="true"
        role="tree"
        aria-label="Category tree"
        aria-orientation="horizontal"
        className="relative overflow-hidden rounded-card border border-hairline bg-card select-none touch-none"
        style={{ height: canvasHeight }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
      >
        <div
          ref={panRef}
          className="absolute left-0 top-0 origin-top-left touch-none"
          style={{
            width: layout.width || "100%",
            height: layout.height || "100%",
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${renderScale})`,
            transition: reduceMotion ? "none" : undefined,
            // Consumed by TreeNodeRow hit zones: they grow by 1/scale so a
            // fitted (shrunken) canvas still yields ≥44pt touch targets.
            ["--tree-scale" as string]: renderScale,
          }}
        >
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            width={layout.width}
            height={layout.height}
          >
            {layout.connectors.map((c) => (
              <BranchConnector
                key={c.id}
                connector={c}
                active={isActiveEdge(c, lineage)}
              />
            ))}
          </svg>

          {layout.nodes.map((box) => {
            const item = findIn(visibleRoots, box.id)!;
            const original = findIn(roots, box.id);
            return (
              <TreeNodeRow
                key={box.id}
                item={item}
                x={box.x}
                y={box.y}
                selected={box.id === selectedId}
                expanded={!collapsed.has(box.id)}
                hasChildren={(original?.children.length ?? 0) > 0}
                spendSharePercent={
                  grandSpentCents > 0
                    ? Math.round(
                        (item.totalMonthlySpentCents / grandSpentCents) * 100
                      )
                    : null
                }
                currency={currency}
                onSelect={() => setSelectedId(box.id)}
                onToggleExpand={() => toggle(box.id)}
              />
            );
          })}
        </div>

        {visibleRoots.length === 0 && (
          <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-body text-text-secondary">
            No categories to chart yet — create one from the List tab.
          </p>
        )}
      </div>

      {selected && (
        <NodeInspectorSheet
          item={selected}
          currency={currency}
          onClose={() => setSelectedId(null)}
          onEdit={() => {
            onEditRequest?.(selected.id);
            setSelectedId(null);
          }}
          onDelete={() => {
            onDeleteRequest?.(selected.id);
            setSelectedId(null);
          }}
        />
      )}
    </div>
  );
}

/** An edge glows when both ends sit on the selected lineage. */
function isActiveEdge(
  c: { id: string },
  lineage: ReadonlySet<string> | null
): boolean {
  if (lineage === null) return false;
  const [fromId, toId] = c.id.split("->");
  return lineage.has(fromId) && lineage.has(toId);
}

/** Selected id plus every ancestor up to its root (empty when absent). */
function collectLineage(
  roots: readonly CategoryTreeItem[],
  selectedId: UUID
): ReadonlySet<string> {
  const chain: string[] = [];
  if (findPath(roots, selectedId, chain)) return new Set(chain);
  return new Set();
}

function findPath(
  nodes: readonly CategoryTreeItem[],
  id: UUID,
  trail: string[]
): boolean {
  for (const n of nodes) {
    trail.push(n.id);
    if (n.id === id) return true;
    if (findPath(n.children, id, trail)) return true;
    trail.pop();
  }
  return false;
}

function pruneCollapsed(
  roots: readonly CategoryTreeItem[],
  collapsed: ReadonlySet<string>
): CategoryTreeItem[] {
  return roots.map((root) => {
    if (collapsed.has(root.id)) return { ...root, children: [] };
    return { ...root, children: pruneCollapsed(root.children, collapsed) };
  });
}

/** Ids of every node that owns children — the folded-first default set. */
function collectParentIds(roots: readonly CategoryTreeItem[]): string[] {
  const ids: string[] = [];
  const walk = (nodes: readonly CategoryTreeItem[]): void => {
    for (const n of nodes) {
      if (n.children.length > 0) ids.push(n.id);
      walk(n.children);
    }
  };
  walk(roots);
  return ids;
}

function findIn(
  nodes: readonly CategoryTreeItem[],
  id: UUID
): CategoryTreeItem | null {
  for (const n of nodes) {
    if (n.id === id) return n;
    const hit = findIn(n.children, id);
    if (hit) return hit;
  }
  return null;
}
