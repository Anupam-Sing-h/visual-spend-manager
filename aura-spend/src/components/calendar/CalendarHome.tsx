"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { format } from "date-fns";
import { CalendarModeToggle } from "@/components/calendar/CalendarModeToggle";
import { MonthHeader } from "@/components/calendar/MonthHeader";
import { PageHeader } from "@/components/layout/PageHeader";
import { NoticeHost } from "@/components/providers/NoticeHost";
import { useRepository } from "@/components/providers/StorageProvider";
import { useShallow } from "zustand/react/shallow";
import {
  hydrateViewPrefs,
  useAppStore,
} from "@/stores/useAppStore";
import { ensureSeedTaxonomy } from "@/services/storage/seedTaxonomy";
import { swipeDirection, usePeriodNav } from "@/hooks/usePeriodNav";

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
// Issue #18: its own chunk — the once-only suggestion never enters the route's
// initial graph, and the component observes/claims only inside Month view.
const BudgetSuggestionCard = dynamic(
  () =>
    import("@/components/calendar/BudgetSuggestionCard").then(
      (m) => m.BudgetSuggestionCard
    ),
  { ssr: false }
);
const WeekStrip = dynamic(
  () => import("@/components/calendar/WeekStrip").then((m) => m.WeekStrip),
  { ssr: false, loading: () => <BlockSkeleton height="h-20" /> }
);
const DayTimeline = dynamic(
  () => import("@/components/calendar/DayTimeline").then((m) => m.DayTimeline),
  { ssr: false, loading: () => <BlockSkeleton height="h-40" /> }
);
// P1-08: first-run onboarding rides its own chunk — the calendar initial
// graph never includes it (size gate proves this).
const OnboardingHost = dynamic(
  () =>
    import("@/components/onboarding/OnboardingFlow").then(
      (m) => m.OnboardingHost
    ),
  { ssr: false }
);
// Issue #23: own dynamic chunk — keeps live-query and prompt UI out of
// Calendar's initial graph while firing only on Calendar idle.
const AudioTickPromptCard = dynamic(
  () =>
    import("@/components/calendar/AudioTickPromptCard").then(
      (m) => m.AudioTickPromptCard
    ),
  { ssr: false }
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
 * One swipe model (P1-06 · D5): horizontal swipes move to the previous/next
 * period. Mode switches happen only through the Month/Week toggle.
 */
export default function CalendarHome() {
  const { activeMonth, activeDate, viewMode } = useAppStore(
    useShallow((s) => ({
      activeMonth: s.activeMonth,
      activeDate: s.activeDate,
      viewMode: s.viewMode,
    }))
  );
  const getRepository = useRepository();
  const [today, setToday] = useState<string | null>(null);
  const { goPeriod, slidePhase, slideDir, contentKey } = usePeriodNav();
  // Single swipe model (P1-06 · D5): one gesture, period navigation.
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
    const dir = swipeDirection(touchStartRef.current, {
      x: e.changedTouches[0]!.clientX,
      y: e.changedTouches[0]!.clientY,
    });
    touchStartRef.current = null;
    if (dir !== 0) goPeriod(dir);
  };

  useEffect(() => {
    const now = format(new Date(), "yyyy-MM-dd");
    hydrateViewPrefs(now);
    setToday(now);
    void getRepository()
      .then((repo) => repo.materializeAutoLogBills(now))
      .catch(() => undefined);
    // P1-08a: seed the starter taxonomy once on fresh vaults (no-op after).
    void getRepository()
      .then((repo) => ensureSeedTaxonomy(repo))
      .catch(() => undefined);
  }, [getRepository]);

  // A resident PWA can cross midnight: keep "today" (and issue-#18 rollover)
  // truthful without requiring a reload.
  useEffect(() => {
    let timer = 0;
    let cancelled = false;
    const refresh = () => {
      const now = format(new Date(), "yyyy-MM-dd");
      setToday((previous) => (previous === now ? previous : now));
    };
    const scheduleMidnight = () => {
      if (cancelled) return;
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1
      );
      timer = window.setTimeout(() => {
        refresh();
        scheduleMidnight();
      }, Math.max(1000, nextMidnight.getTime() - now.getTime()));
    };
    const onVisibility = () => {
      if (document.visibilityState !== "hidden") refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onVisibility);
    scheduleMidnight();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onVisibility);
    };
  }, []);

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
      data-slide-phase={slidePhase ?? undefined}
      data-slide-dir={slidePhase === null ? undefined : slideDir < 0 ? "prev" : "next"}
    >
      {/* P2-11 dense PageHeader (D8 revised): the MonthHeader pill docks
          into row 1 with the month as the page h1 — one row saved above
          the grid. Same dense skeleton as Categories + Reports; the grid
          below is untouched. */}
      <PageHeader
        testId="calendar-header"
        density="dense"
        stepper={<MonthHeader />}
        tabs={<CalendarModeToggle />}
      />

      <NoticeHost />

      <OnboardingHost />
      <AudioTickPromptCard
        todayIso={today}
        budgetSuggestionMonthActive={
          viewMode === "month" && activeMonth === today.slice(0, 7)
        }
      />

      {viewMode === "week" && <WeekStrip todayIso={today} />}

      {viewMode === "month" ? (
        <div
          key={`month-${activeMonth}-${contentKey}`}
          style={{ "--slide-from": slideDir < 0 ? "-16px" : "16px" } as React.CSSProperties}
          className="slide-enter flex flex-col gap-stack-gap transition-opacity duration-150"
        >
          {/* P0-04: KPIs are "as of today" — never the selected day, or the
              projection/days-left jump whenever a past day is tapped. */}
          <KpiCard yearMonth={activeMonth} todayIso={today} />
          <BudgetSuggestionCard yearMonth={activeMonth} todayIso={today} />
          <div className="vt-grid">
            <CalendarGrid yearMonth={activeMonth} todayIso={undefined} />
          </div>
        </div>
      ) : (
        <div
          key={`week-${activeDate}-${contentKey}`}
          style={{ "--slide-from": slideDir < 0 ? "-16px" : "16px" } as React.CSSProperties}
          className="slide-enter transition-opacity duration-150"
        >
          <div className="vt-grid">
            <DayTimeline />
          </div>
        </div>
      )}

    </div>
  );
}
