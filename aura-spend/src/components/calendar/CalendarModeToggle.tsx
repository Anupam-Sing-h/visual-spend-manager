"use client";

import { motion, useReducedMotion } from "motion/react";
import { useAppStore, type CalendarViewMode } from "@/stores/useAppStore";
import { cn } from "@/lib/cn";

const MODES: Array<{ value: CalendarViewMode; label: string }> = [
  { value: "month", label: "Month" },
  { value: "week", label: "Week" },
];

/**
 * Segmented control matching the Reports tab bar: Month ⇄ Week toggle.
 */
export function CalendarModeToggle() {
  const viewMode = useAppStore((s) => s.viewMode);
  const setViewMode = useAppStore((s) => s.setViewMode);
  const reduceMotion = useReducedMotion();

  return (
    <div
      role="tablist"
      aria-label="Calendar mode"
      data-testid="mode-toggle"
      className="relative mx-auto mb-stack-gap flex w-full max-w-xs overflow-hidden rounded-full border border-hairline bg-card p-1 shadow-sm"
    >
      {MODES.map((mode) => {
        const active = viewMode === mode.value;
        return (
          <button
            key={mode.value}
            type="button"
            role="tab"
            aria-selected={active}
            data-testid={`mode-${mode.value}`}
            onClick={() => setViewMode(mode.value)}
            className={cn(
              "relative z-10 flex-1 rounded-full py-2 text-body font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              active
                ? "text-white font-semibold"
                : "text-text-secondary hover:text-text-primary"
            )}
          >
            {active && (
              <motion.span
                layoutId="calendar-mode-toggle-pill"
                className="absolute inset-0 rounded-full bg-accent shadow-sm"
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 350, damping: 28 }
                }
              />
            )}
            <span className="relative z-10">{mode.label}</span>
          </button>
        );
      })}
    </div>
  );
}
