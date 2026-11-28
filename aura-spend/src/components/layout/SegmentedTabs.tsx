"use client";

import type { KeyboardEvent } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/cn";
import { spring } from "@/lib/motion";
import { isV2Theme } from "@/lib/theme-config";
import { useThemeStore } from "@/stores/useThemeStore";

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
 * Canonical segmented control (RC6-06 pill unification · P1-04 restyle).
 *
 * Every view switcher (Calendar Month/Week, Categories List/Tree, Reports
 * section tabs) shares ONE set of metrics — equal thickness by
 * construction, rendered in the PageHeader tabs slot (row 3) on all
 * screens: `min-h-10` container + `min-h-11` buttons (44pt floor), `p-1`
 * inset, sliding thumb. Behavior stays per-screen: selection,
 * testids, roving-tabindex/panel wiring and tablist key handling are all
 * caller-owned props. Flat material only (I18); no blurred surfaces.
 *
 * P1-04 (v2 themes): neutral canvas track with a raised card thumb and
 * accent-ink labels — the accent fill no longer doubles as "good" green
 * (F20). Legacy themes keep the frozen accent-fill pill. Metrics are
 * identical in both branches (the pill-thickness e2e).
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
  // P1-04: v2 themes get the neutral-track + card-thumb restyle; legacy
  // themes keep the frozen accent-fill pill. Metrics identical either way.
  const v2 = isV2Theme(useThemeStore((s) => s.theme));

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-testid={testId}
      onKeyDown={onKeyDown}
      className={cn(
        "relative flex min-h-10 w-full overflow-hidden rounded-full border border-hairline p-1 shadow-sm",
        v2 ? "bg-canvas" : "bg-card"
      )}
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
              "relative z-10 flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-full px-3 text-body font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-4",
              v2
                ? active
                  ? "text-accent-ink font-semibold"
                  : "text-text-secondary hover:text-text-primary"
                : active
                  ? "text-on-accent font-semibold"
                  : "text-text-secondary hover:text-text-primary"
            )}
          >
            {active && (
              <motion.span
                aria-hidden="true"
                data-segment-thumb
                layoutId={layoutId}
                className={cn(
                  "absolute inset-0 rounded-full",
                  v2 ? "bg-card shadow-sm" : "bg-accent shadow-sm"
                )}
                transition={reduceMotion ? { duration: 0 } : spring.pill}
              />
            )}
            <span data-segment-label className="relative z-10 whitespace-nowrap">
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
