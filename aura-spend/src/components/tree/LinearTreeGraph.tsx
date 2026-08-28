"use client";

import { useMemo, useRef, useState } from "react";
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
 * Screen 8 — spatial org-chart canvas (S04-T05): flat node cards over an
 * SVG bezier layer, drag-to-pan, zoom steps, tap-to-inspect Liquid Glass
 * drawer. Expand/collapse animates via transform/opacity only and honors
 * prefers-reduced-motion (I17); the component lives behind the categories
 * route so its cost never enters other bundles (I21).
 *
 * Expansion model: every branch starts VISIBLE (stitch parity); `collapsed`
 * holds the ids whose subtrees are folded away.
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

  const selected =
    selectedId !== null ? findIn(visibleRoots, selectedId) : null;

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
      <div className="flex items-center justify-between">
        <span
          data-testid="tree-stats"
          className="text-label uppercase text-text-secondary"
        >
          {roots.length} parent {roots.length === 1 ? "category" : "categories"}{" "}
          · {countAll(visibleRoots)} shown
        </span>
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
              setCollapsed(new Set());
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
        data-testid="tree-canvas"
        data-no-swipe="true"
        role="tree"
        aria-label="Category tree"
        className="relative overflow-hidden rounded-card border border-hairline bg-card select-none touch-none"
        style={{ height: 380 }}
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
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${ZOOM_STEPS[zoomIndex]})`,
            transition: reduceMotion ? "none" : undefined,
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
                active={isActiveEdge(c, selectedId)}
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

/** The inspected node's own branch (in OR out) carries the accent stroke. */
function isActiveEdge(c: { id: string }, selectedId: UUID | null): boolean {
  if (selectedId === null) return false;
  const [fromId, toId] = c.id.split("->");
  return fromId === selectedId || toId === selectedId;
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

function countAll(nodes: readonly CategoryTreeItem[]): number {
  return nodes.reduce((sum, n) => sum + 1 + countAll(n.children), 0);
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
