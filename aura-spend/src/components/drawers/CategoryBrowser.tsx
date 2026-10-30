"use client";

import { ChevronLeft } from "lucide-react";
import type { CategoryTreeItem } from "@/types/models";
import { categoryIcon } from "@/lib/categoryIcons";
import { cn } from "@/lib/cn";

/**
 * Depth guard (PRD FR-LOG-03): the log flow browses at most TWO levels.
 * Even if malformed/legacy data contains deeper nodes, they are filtered
 * out here — depth ≥2 subtrees are unreachable from this picker by
 * construction (defensive test proves it against planted depth-3 data).
 */
const MAX_BROWSE_DEPTH = 1;

interface CategoryBrowserProps {
  tree: CategoryTreeItem[] | undefined;
  /** Currently entered parent id, null = root level. */
  openParentId: string | null;
  onOpenParent: (parentId: string | null) => void;
  onSelectLeaf: (leafId: string) => void;
}

export function CategoryBrowser({
  tree,
  openParentId,
  onOpenParent,
  onSelectLeaf,
}: CategoryBrowserProps) {
  if (tree === undefined) {
    return (
      <div className="grid grid-cols-3 gap-2" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="h-20 animate-pulse rounded-card bg-hairline" />
        ))}
      </div>
    );
  }

  const roots = [...tree]
    .filter(
      (node) =>
        !node.isArchived && node.depth === 0 && node.systemKey === undefined
    )
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const openParent =
    openParentId !== null
      ? (roots.find((root) => root.id === openParentId) ?? null)
      : null;

  // Breadcrumb trail (parent scope): back-tracking never touches the amount.
  const trail: Array<{ id: string | null; label: string }> = [
    { id: null, label: "Categories" },
  ];
  if (openParent !== null) {
    trail.push({ id: openParent.id, label: openParent.name });
  }

  return (
    <div className="w-full">
      <nav aria-label="Category breadcrumb" className="mb-2 flex items-center gap-1">
        {trail.map((crumb, index) => (
          <span key={crumb.id ?? "root"} className="flex items-center gap-1">
            {index > 0 && (
              <ChevronLeft
                size={12}
                strokeWidth={1.5}
                aria-hidden="true"
                className="rotate-180 text-text-secondary"
              />
            )}
            <button
              type="button"
              onClick={() => onOpenParent(crumb.id)}
              aria-current={index === trail.length - 1 ? "page" : undefined}
              className={cn(
                "max-w-40 truncate rounded-md px-1.5 py-0.5 text-[12px] font-semibold",
                index === trail.length - 1
                  ? "text-text-primary"
                  : "text-accent hover:bg-hairline"
              )}
            >
              {crumb.label}
            </button>
          </span>
        ))}
      </nav>

      {openParent === null ? (
        <div role="group" aria-label="Parent categories" className="grid grid-cols-3 gap-2">
          {roots.map((root) => {
            const Icon = categoryIcon(root.icon);
            const children = root.children.filter(
              (child) =>
                child.depth <= MAX_BROWSE_DEPTH &&
                !child.isArchived &&
                child.systemKey === undefined
            );
            const isEmpty = children.length === 0;
            return (
              <button
                key={root.id}
                type="button"
                disabled={isEmpty}
                data-testid="browse-parent"
                data-category-id={root.id}
                onClick={() => onOpenParent(root.id)}
                className={cn(
                  "flex min-h-20 flex-col items-center justify-center gap-1 rounded-card border border-hairline bg-card px-1 transition-colors",
                  isEmpty
                    ? "cursor-not-allowed opacity-40"
                    : "transition-colors active:bg-hairline"
                )}
              >
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 items-center justify-center rounded-full"
                  style={{ backgroundColor: `${root.colorHex}26`, color: root.colorHex }}
                >
                  <Icon size={15} strokeWidth={1.5} />
                </span>
                <span className="w-full truncate text-center text-[10px] font-semibold uppercase leading-none text-text-primary">
                  {root.name}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div role="group" aria-label={`Sub-categories of ${openParent.name}`} className="grid grid-cols-3 gap-2">
          {openParent.children
            .filter(
              (child) =>
                child.depth <= MAX_BROWSE_DEPTH &&
                !child.isArchived &&
                child.systemKey === undefined
            )
            .map((child) => {
              const Icon = categoryIcon(child.icon);
              return (
                <button
                  key={child.id}
                  type="button"
                  data-testid="browse-leaf"
                  data-category-id={child.id}
                  onClick={() => onSelectLeaf(child.id)}
                  className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-card border border-hairline bg-card px-1 transition-colors active:bg-hairline"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-7 w-7 items-center justify-center rounded-full"
                    style={{ backgroundColor: `${child.colorHex}26`, color: child.colorHex }}
                  >
                    <Icon size={15} strokeWidth={1.5} />
                  </span>
                  <span className="w-full truncate text-center text-[10px] font-semibold leading-none text-text-primary">
                    {child.name}
                  </span>
                </button>
              );
            })}
          {openParent.children.filter(
            (c) =>
              c.depth <= MAX_BROWSE_DEPTH &&
              !c.isArchived &&
              c.systemKey === undefined
          ).length === 0 && (
            <p className="col-span-3 py-4 text-center text-body text-text-secondary">
              No sub-categories here yet.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
