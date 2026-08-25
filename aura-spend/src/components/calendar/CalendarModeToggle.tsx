"use client";

import { useAppStore, type CalendarViewMode } from "@/stores/useAppStore";
import { cn } from "@/lib/cn";

const MODES: Array<{ value: CalendarViewMode; label: string }> = [
  { value: "month", label: "Month" },
  { value: "week", label: "Week" },
];

/**
 * iOS-style segmented control (stitch screens 1–2): month ⇄ week toggle.
 * The choice lives in the store (persisted via view prefs — FR-CAL-06);
 * switching re-renders only the view slot, never the shell (I14).
 */
export function CalendarModeToggle() {
  const viewMode = useAppStore((s) => s.viewMode);
  const setViewMode = useAppStore((s) => s.setViewMode);

  return (
    <div
      role="tablist"
      aria-label="Calendar mode"
      data-testid="mode-toggle"
      className="mx-auto mb-stack-gap flex w-full max-w-56 rounded-lg border border-hairline bg-hairline/40 p-1"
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
              "min-h-9 flex-1 rounded-md px-3 text-label font-semibold uppercase transition-colors",
              active
                ? "bg-card text-text-primary shadow-sm"
                : "text-text-secondary hover:text-text-primary"
            )}
          >
            {mode.label}
          </button>
        );
      })}
    </div>
  );
}
