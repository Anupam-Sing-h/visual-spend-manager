"use client";

import { SegmentedTabs } from "@/components/layout/SegmentedTabs";
import { useAppStore, type CalendarViewMode } from "@/stores/useAppStore";

const MODES: Array<{ value: CalendarViewMode; label: string }> = [
  { value: "month", label: "Month" },
  { value: "week", label: "Week" },
];

/**
 * Segmented control matching the Reports tab bar: Month ⇄ Week toggle.
 * Chrome + metrics come from the shared SegmentedTabs (RC6-06).
 */
export function CalendarModeToggle() {
  const viewMode = useAppStore((s) => s.viewMode);
  const setViewMode = useAppStore((s) => s.setViewMode);

  return (
    <SegmentedTabs
      options={MODES.map((mode) => ({
        value: mode.value,
        label: mode.label,
        testId: `mode-${mode.value}`,
      }))}
      value={viewMode}
      onChange={setViewMode}
      ariaLabel="Calendar mode"
      layoutId="calendar-mode-toggle-pill"
      testId="mode-toggle"
    />
  );
}
