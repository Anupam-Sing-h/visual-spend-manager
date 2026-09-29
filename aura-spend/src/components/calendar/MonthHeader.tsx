"use client";

import { useCallback } from "react";
import { format } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useShallow } from "zustand/react/shallow";
import { useAppStore } from "@/stores/useAppStore";
import { shiftYearMonth } from "@/utils/projection";

const SWIPE_THRESHOLD_PX = 56;

/**
 * Month navigation header (PRD FR-CAL-06 · stitch screen 1 header region).
 *
 * Fully store-driven: the visible month is the single source of truth for
 * BOTH the title and the navigation targets, so rapid taps can never compute
 * a stale offset (a controlled-prop variant desynced under double-clicks —
 * caught by the selector round-trip test). Instant perceived switching
 * (<100 ms): the action only flips the store key; grids/KPIs re-derive
 * synchronously from memoized data. Swipe AND chevrons AND arrow keys work;
 * no route change ever happens (I14). Title is client-formatted (I07).
 */
export function MonthHeader() {
  const { yearMonth, setActiveMonth } = useAppStore(
    useShallow((s) => ({
      yearMonth: s.activeMonth,
      setActiveMonth: s.setActiveMonth,
    }))
  );
  const reduceMotion = useReducedMotion();

  const goPrev = useCallback(() => {
    const current = useAppStore.getState().activeMonth;
    if (current !== null) setActiveMonth(shiftYearMonth(current, -1));
  }, [setActiveMonth]);

  const goNext = useCallback(() => {
    const current = useAppStore.getState().activeMonth;
    if (current !== null) setActiveMonth(shiftYearMonth(current, 1));
  }, [setActiveMonth]);

  function handleKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      goPrev();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      goNext();
    }
  }

  // Pre-hydration guard: the header mounts inside ClientOnly, so this only
  // shields against future misuse outside the hydrated shell.
  if (yearMonth === null) return null;

  const title = format(
    new Date(Number(yearMonth.slice(0, 4)), Number(yearMonth.slice(5, 7)) - 1, 1, 12, 0, 0),
    "MMMM yyyy"
  );

  // Pill chrome matches the Reports + Categories month steppers (shared
  // design language): chevrons and label live inside one rounded-full
  // hairline container. Drag/keyboard/store behavior below is unchanged.
  // NOTE (RC6-01): the stepper is ALWAYS full-width — the compact
  // shrink-wrapped variant is retired. PageHeader docks this in the row-2
  // slot on every month-scoped screen, so the month target sits at
  // identical coordinates across tabs.
  return (
    <motion.div
      data-testid="month-header"
      onKeyDown={handleKeyDown}
      drag={reduceMotion ? false : "x"}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.18}
      onDragEnd={(_, info) => {
        if (info.offset.x <= -SWIPE_THRESHOLD_PX) goNext();
        else if (info.offset.x >= SWIPE_THRESHOLD_PX) goPrev();
      }}
      className="flex w-full items-center"
    >
      <div className="flex w-full items-center rounded-full border border-hairline bg-card p-1 shadow-sm">
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous month"
          data-testid="month-prev"
          className="flex min-h-9 min-w-11 items-center justify-center rounded-full text-text-secondary transition-colors hover:bg-hairline/40 hover:text-text-primary"
        >
          <ChevronLeft size={15} strokeWidth={1.5} aria-hidden="true" />
        </button>

        <h2
          className="min-w-24 flex-1 select-none text-center text-body tabular text-text-primary"
          suppressHydrationWarning
        >
          {title}
        </h2>

        <button
          type="button"
          onClick={goNext}
          aria-label="Next month"
          data-testid="month-next"
          className="flex min-h-9 min-w-11 items-center justify-center rounded-full text-text-secondary transition-colors hover:bg-hairline/40 hover:text-text-primary"
        >
          <ChevronRight size={15} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
    </motion.div>
  );
}
