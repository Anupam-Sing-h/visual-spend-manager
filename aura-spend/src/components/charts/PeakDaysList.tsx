"use client";

import { format, parseISO } from "date-fns";
import { formatCents, type SupportedCurrency } from "@/utils/money";
import { cn } from "@/lib/cn";

/**
 * PeakDaysList — top-5 highest-spend days ranked (S05-T07).
 * Mutually highlight-linked with VelocityBars via the parent.
 * #42 a11y: rows toggle the highlight (click again to clear), so the
 * state is announced as aria-pressed, never aria-current.
 */

export interface PeakDayRow {
  isoDate: string;
  cents: number;
}

interface PeakDaysListProps {
  days: PeakDayRow[];
  activeDate: string | null;
  onSelect: (isoDate: string | null) => void;
  currency: SupportedCurrency;
  testId?: string;
}

export function PeakDaysList({
  days,
  activeDate,
  onSelect,
  currency,
  testId = "peak-days",
}: PeakDaysListProps) {
  if (days.length === 0) {
    return (
      <p className="text-body text-text-secondary" data-testid={`${testId}-empty`}>
        No peak days this month.
      </p>
    );
  }

  return (
    <ol aria-label="Peak spend days" data-testid={testId} className="flex flex-col">
      {days.map((day, index) => {
        const isActive = activeDate === day.isoDate;
        return (
          /* P2-05: mount-only fade; 30 ms stagger capped at 8. */
          <li
            key={day.isoDate}
            className="chart-fade-in border-t border-hairline first:border-t-0"
            style={{ animationDelay: `${Math.min(index, 7) * 30}ms` }}
          >
            <button
              type="button"
              aria-pressed={isActive}
              data-testid={`${testId}-row-${day.isoDate}`}
              data-active={isActive ? "true" : "false"}
              onClick={() => onSelect(isActive ? null : day.isoDate)}
              className={cn(
                "flex min-h-11 w-full items-center justify-between py-2 text-left",
                isActive && "rounded-card bg-accent/10 px-2"
              )}
            >
              <span className="text-body text-text-primary" suppressHydrationWarning>
                {format(parseISO(day.isoDate), "EEE, MMM d, yyyy")}
              </span>
              <span className="text-body tabular text-text-primary" data-testid={`${testId}-value-${day.isoDate}`}>
                {formatCents(day.cents, currency)}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
