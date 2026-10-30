"use client";

import { memo } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import type { CategoryNode } from "@/types/models";
import { categoryIcon } from "@/lib/categoryIcons";
import { cn } from "@/lib/cn";

interface SmartLeafChipsProps {
  chips: CategoryNode[] | undefined;
  onSelect: (category: CategoryNode) => void;
  selectedId?: string | null;
  inset?: boolean;
}

/**
 * Top-6 leaf shortcut chips (PRD FR-LOG-02 · invariant I15 · stitch screen 4
 * category tiles). The ranking comes from the §8.4 scorer through the live
 * seam — tapping ONE chip with an amount entered completes the log: the
 * entire fast path is exactly two taps (keypad digits excluded).
 *
 * While the scorer warms up (undefined) a calm skeleton row holds the
 * geometry so the sheet never jumps.
 */
export const SmartLeafChips = memo(function SmartLeafChips({
  chips,
  onSelect,
  selectedId,
  inset = false,
}: SmartLeafChipsProps) {
  return (
    <div className={cn("w-full", !inset && "px-container-margin")}>
      <p className="mb-2 text-label uppercase text-text-secondary font-semibold">
        Quick categories
      </p>
      {chips === undefined ? (
        <div className="flex gap-2" aria-hidden="true">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="h-16 w-16 animate-pulse rounded-card bg-hairline" />
          ))}
        </div>
      ) : chips.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-hairline bg-card/40 p-4 text-center">
          <p className="text-body text-text-secondary">
            No categories yet — Save logs as Uncategorized, or create one.
          </p>
          <Link
            href="/categories"
            data-testid="create-first-category-link"
            className="flex min-h-10 items-center gap-1.5 rounded-full bg-accent px-4 text-body font-semibold text-on-accent shadow-sm transition-transform active:scale-(--press-scale)"
          >
            <Plus size={16} strokeWidth={2} />
            Create Category
          </Link>
        </div>
      ) : (
        <div
          role="group"
          aria-label="Most used categories"
          data-testid="leaf-chips"
          className={cn("flex overflow-x-auto pb-1", inset ? "gap-1.5" : "gap-2")}
        >
          {chips.map((category) => {
            const Icon = categoryIcon(category.icon);
            const isSelected = selectedId === category.id;
            return (
              <button
                key={category.id}
                type="button"
                data-testid="leaf-chip"
                data-category-id={category.id}
                onClick={() => onSelect(category)}
                className={cn(
                  "flex min-h-16 w-[76px] shrink-0 flex-col items-center justify-center gap-1 rounded-card border transition-all active:scale-(--press-scale)",
                  isSelected
                    ? "border-accent bg-accent/15 ring-2 ring-accent"
                    : "border-hairline bg-card hover:border-hairline/80"
                )}
              >
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: `${category.colorHex}26`,
                    color: category.colorHex,
                  }}
                >
                  <Icon size={15} strokeWidth={1.5} />
                </span>
                <span className="w-full min-h-[28px] px-1 text-center text-[11px] font-medium normal-case leading-tight text-text-secondary line-clamp-2">
                  {category.name}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
});
