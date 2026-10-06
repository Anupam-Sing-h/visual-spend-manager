"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { format } from "date-fns";
import { CalendarDrawers } from "@/components/drawers/CalendarDrawers";
import { CalendarModeToggle } from "@/components/calendar/CalendarModeToggle";
import { MonthHeader } from "@/components/calendar/MonthHeader";
import { PageHeader } from "@/components/layout/PageHeader";
import { useRepository } from "@/components/providers/StorageProvider";
import { useShallow } from "zustand/react/shallow";
import {
  hydrateViewPrefs,
  useAppStore,
} from "@/stores/useAppStore";

/**
 * Data-bound surfaces are ASYNC CHUNKS (I21 · S03 budget recovery): their
 * modules consume the live-query seam, which drags dexie + the repository
 * engine behind them. Splitting them keeps every route's INITIAL graph free
 * of the storage engine while the shell (header/toggle) paints instantly.
 * Local static hosting makes the chunk fetch effectively instant after
 * first load; perceived month/tab switching stays <100 ms (I14).
 */
const CalendarGrid = dynamic(
  () => import("@/components/calendar/CalendarGrid").then((m) => m.CalendarGrid),
  { ssr: false, loading: () => <BlockSkeleton height="h-72" /> }
);
const KpiCard = dynamic(
  () => import("@/components/calendar/KpiCard").then((m) => m.KpiCard),
  { ssr: false, loading: () => <BlockSkeleton height="h-32" /> }
);
const WeekStrip = dynamic(
  () => import("@/components/calendar/WeekStrip").then((m) => m.WeekStrip),
  { ssr: false, loading: () => <BlockSkeleton height="h-20" /> }
);
const DayTimeline = dynamic(
  () => import("@/components/calendar/DayTimeline").then((m) => m.DayTimeline),
  { ssr: false, loading: () => <BlockSkeleton height="h-40" /> }
);

function BlockSkeleton({ height }: { height: string }) {
  return (
    <div
      aria-busy="true"
      className={`${height} animate-pulse rounded-card border border-hairline bg-card`}
    />
  );
}

/**
 * Calendar Hub (screens 1–2 · PRD §7.1–7.2).
 * Supports tap and horizontal swipe gestures (gallery-like sliding) between Month & Week.
 */
export default function CalendarHome() {
  const { activeMonth, activeDate, viewMode, setViewMode } = useAppStore(
    useShallow((s) => ({
      activeMonth: s.activeMonth,
      activeDate: s.activeDate,
      viewMode: s.viewMode,
      setViewMode: s.setViewMode,
    }))
  );
  const getRepository = useRepository();
  const [today, setToday] = useState<string | null>(null);

  // Swipe gesture tracking
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0]!.clientX,
      y: e.touches[0]!.clientY,
    };
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.changedTouches.length !== 1) return;
    const deltaX = e.changedTouches[0]!.clientX - touchStartRef.current.x;
    const deltaY = e.changedTouches[0]!.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    // Must be predominantly horizontal and exceed 45px threshold
    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 45) {
      if (deltaX < 0 && viewMode === "month") {
        // Swipe Left: Month -> Week
        setViewMode("week");
      } else if (deltaX > 0 && viewMode === "week") {
        // Swipe Right: Week -> Month
        setViewMode("month");
      }
    }
  };

  useEffect(() => {
    const now = format(new Date(), "yyyy-MM-dd");
    hydrateViewPrefs(now);
    setToday(now);
    void getRepository()
      .then((repo) => repo.materializeAutoLogBills(now))
      .catch(() => undefined);
  }, [getRepository]);

  if (today === null || activeMonth === null || activeDate === null) {
    return (
      <div className="flex flex-col gap-stack-gap p-container-margin" aria-busy="true">
        <div className="h-9 w-40 animate-pulse rounded-lg bg-hairline" />
        <div className="h-12 animate-pulse rounded-lg bg-hairline" />
        <div className="h-32 animate-pulse rounded-card bg-hairline" />
        <div className="h-72 animate-pulse rounded-card bg-hairline" />
      </div>
    );
  }

  return (
    <div
      className="flex flex-col gap-stack-gap p-container-margin pb-content-clearance"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {/* Canonical PageHeader (RC6-01): Title → full-width stepper →
          view tabs. Same skeleton as Categories + Reports; the grid below
          is untouched. */}
      <PageHeader
        testId="calendar-header"
        title="Calendar"
        stepper={<MonthHeader />}
        tabs={<CalendarModeToggle />}
      />

      {viewMode === "week" && <WeekStrip todayIso={today} />}

      {viewMode === "month" ? (
        <div className="flex flex-col gap-stack-gap transition-opacity duration-150">
          {/* P0-04: KPIs are "as of today" — never the selected day, or the
              projection/days-left jump whenever a past day is tapped. */}
          <KpiCard yearMonth={activeMonth} todayIso={today} />
          <CalendarGrid yearMonth={activeMonth} todayIso={undefined} />
        </div>
      ) : (
        <div className="transition-opacity duration-150">
          <DayTimeline />
        </div>
      )}

      <CalendarDrawers />
    </div>
  );
}
