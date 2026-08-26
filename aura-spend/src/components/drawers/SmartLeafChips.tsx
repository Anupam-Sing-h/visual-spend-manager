"use client";

import { memo } from "react";
import type { CategoryNode } from "@/types/models";
import { categoryIcon } from "@/lib/categoryIcons";
import { cn } from "@/lib/cn";

interface SmartLeafChipsProps {
  chips: CategoryNode[] | undefined;
  onSelect: (category: CategoryNode) => void;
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
}: SmartLeafChipsProps) {
  return (
    <div className="w-full px-container-margin">
      <p className="mb-2 text-label uppercase text-text-secondary">
        Quick categories
      </p>
      {chips === undefined ? (
        <div className="flex gap-2" aria-hidden="true">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="h-16 w-16 animate-pulse rounded-card bg-hairline" />
          ))}
        </div>
      ) : chips.length === 0 ? (
        <p className="text-body text-text-secondary">
          No categories yet — create one to start logging.
        </p>
      ) : (
        <div
          role="group"
          aria-label="Most used categories"
          data-testid="leaf-chips"
          className={cn("flex gap-2 overflow-x-auto pb-1")}
        >
          {chips.map((category) => {
            const Icon = categoryIcon(category.icon);
            return (
              <button
                key={category.id}
                type="button"
                data-testid="leaf-chip"
                data-category-id={category.id}
                onClick={() => onSelect(category)}
                className="flex min-h-16 w-[76px] shrink-0 flex-col items-center justify-center gap-1 rounded-card border border-hairline bg-card transition-colors active:bg-hairline"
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
                <span className="w-full truncate px-1 text-center text-[10px] font-semibold uppercase leading-none text-text-secondary">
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
