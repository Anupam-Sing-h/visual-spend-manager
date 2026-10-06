"use client";

import type { KeyboardEvent } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/cn";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  testId?: string;
  /** Optional tab wiring (roving tabindex + panels); omitted = plain tab. */
  id?: string;
  tabIndex?: number;
  ariaControls?: string;
}

interface SegmentedTabsProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  /** Sliding-pill layout id — unique PER INSTANCE (screens stay mounted). */
  layoutId: string;
  testId?: string;
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
}

/**
 * Canonical segmented control (RC6-06 pill unification).
 *
 * Every view switcher (Calendar Month/Week, Categories List/Tree, Reports
 * section tabs) shares ONE set of metrics — equal thickness by
 * construction, rendered in the PageHeader tabs slot (row 3) on all
 * screens: `min-h-11` container + `min-h-11` buttons (44pt floor), `p-1`
 * inset, sliding accent pill. Behavior stays per-screen: selection,
 * testids, roving-tabindex/panel wiring and tablist key handling are all
 * caller-owned props. Flat material only (I18); no blurred surfaces.
 */
export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  layoutId,
  testId,
  onKeyDown,
}: SegmentedTabsProps<T>) {
  const reduceMotion = useReducedMotion();

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-testid={testId}
      onKeyDown={onKeyDown}
      className="relative flex min-h-10 w-full overflow-hidden rounded-full border border-hairline bg-card p-1 shadow-sm"
    >
      {options.map((option) => {
        const active = value === option.value;
        return (
          <button
            key={option.value}
            id={option.id}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={option.ariaControls}
            tabIndex={option.tabIndex}
            data-testid={option.testId}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative z-10 flex min-h-9 flex-1 items-center justify-center rounded-full px-4 text-body font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              active
                ? "text-on-accent font-semibold"
                : "text-text-secondary hover:text-text-primary"
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-full bg-accent shadow-sm"
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 350, damping: 28 }
                }
              />
            )}
            <span className="relative z-10">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
