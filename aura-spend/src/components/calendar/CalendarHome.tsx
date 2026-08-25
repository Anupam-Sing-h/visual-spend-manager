"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { format } from "date-fns";
import { CalendarDrawers } from "@/components/drawers/CalendarDrawers";
import { CalendarModeToggle } from "@/components/calendar/CalendarModeToggle";
import { MonthHeader } from "@/components/calendar/MonthHeader";
import { useRepository } from "@/components/providers/StorageProvider";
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
  const getRepository = useRepository();
  const [today, setToday] = useState<string | null>(null);

  useEffect(() => {
    const now = format(new Date(), "yyyy-MM-dd");
    hydrateViewPrefs(now);
    setToday(now);
    // Auto-log catch-up (FR-BILL-02 opt-in): materialize past-due cycles of
    // autoLog bills. Fire-and-forget — never blocks first paint (I20).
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
    <div className="flex flex-col gap-stack-gap p-container-margin pb-32">
      <MonthHeader />

      <CalendarModeToggle />

      {viewMode === "week" && <WeekStrip todayIso={today} />}

      {viewMode === "month" ? (
        <>
          <KpiCard yearMonth={activeMonth} todayIso={activeDate} />
          <CalendarGrid yearMonth={activeMonth} todayIso={undefined} />
        </>
      ) : (
        <DayTimeline />
      )}

      <CalendarDrawers />
    </div>
  );
}
