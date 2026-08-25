"use client";

import { useEffect, useState } from "react";
import { format } from "date-fns";
import { CalendarDrawers } from "@/components/drawers/CalendarDrawers";
import { CalendarGrid } from "@/components/calendar/CalendarGrid";
import { CalendarModeToggle } from "@/components/calendar/CalendarModeToggle";
import { KpiCard } from "@/components/calendar/KpiCard";
import { MonthHeader } from "@/components/calendar/MonthHeader";
import { DayTimeline } from "@/components/calendar/DayTimeline";
import { WeekStrip } from "@/components/calendar/WeekStrip";
import { useRepository } from "@/components/providers/StorageProvider";
import {
  hydrateViewPrefs,
  useAppStore,
} from "@/stores/useAppStore";

/**
 * Calendar Hub (screens 1–2 · PRD §7.1–7.2).
 *
 * Client component mounted under ClientOnly by the route: view prefs
 * hydrate from localStorage once post-mount, then every surface derives
 * synchronously from the same two store coordinates (activeMonth /
 * activeDate) and the live-query seam. `today` is captured exactly once
 * so all children agree on the same anchor day.
 */
export default function CalendarHome() {
  const activeMonth = useAppStore((s) => s.activeMonth);
  const activeDate = useAppStore((s) => s.activeDate);
  const viewMode = useAppStore((s) => s.viewMode);
  const repository = useRepository();
  const [today, setToday] = useState<string | null>(null);

  useEffect(() => {
    const now = format(new Date(), "yyyy-MM-dd");
    hydrateViewPrefs(now);
    setToday(now);
    // Auto-log catch-up (FR-BILL-02 opt-in): materialize past-due cycles of
    // autoLog bills. Fire-and-forget — never blocks first paint (I20).
    void repository.materializeAutoLogBills(now).catch(() => undefined);
  }, [repository]);

  if (today === null || activeMonth === null || activeDate === null) {
    return (
      <div className="p-container-margin" aria-busy="true">
        <div className="h-9 w-40 animate-pulse rounded-lg bg-hairline" />
        <div className="mt-stack-gap h-24 animate-pulse rounded-card bg-hairline" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-stack-gap p-container-margin pb-32">
      <MonthHeader />

      <CalendarModeToggle />

      {viewMode === "week" && <WeekStrip todayIso={today} />}

      {viewMode === "month" ? (
        <>
          <KpiCard yearMonth={activeMonth} todayIso={activeDate} />
          <CalendarGrid yearMonth={activeMonth} />
        </>
      ) : (
        <DayTimeline />
      )}

      <CalendarDrawers />
    </div>
  );
}
