"use client";

import { memo } from "react";
import { cn } from "@/lib/cn";

/**
 * Bill commitment dot (FR-CAL-04) — rendered by Sprint 03-T13's projection
 * engine; the cell reserves the geometry from day one so the grid layout is
 * stable across sprints.
 */
export interface DayCellBillDots {
  /** Up to MAX_BILL_DOTS tints (bill colorHex), in due-date order. */
  colors: string[];
  /** Count beyond the visible dots, rendered as "+n". */
  overflow: number;
  /** True when an unpaid occurrence is past due on this cell. */
  hasOverdue: boolean;
}

export const MAX_BILL_DOTS = 3;

interface DayCellProps {
  isoDate: string;
  dayNumber: number;
  inMonth: boolean;
  isToday: boolean;
  /** Formatted daily total; null renders the calm em-dash placeholder. */
  totalLabel: string | null;
  /**
   * Exact total for the accessible label. Day cells may show a fitted
   * (paise-dropped/compact) `totalLabel` — screen readers and tests always
   * get the full figure. Defaults to `totalLabel` when omitted.
   */
  totalExactLabel?: string;
  /** Resolved heatmap band class (S03-T03 engine); undefined = neutral. */
  heatClassName?: string;
  billDots?: DayCellBillDots;
  onSelect: (isoDate: string) => void;
}

/**
 * One calendar cell (PRD FR-CAL-01/02 · stitch screen 1).
 *
 * Material rule (I18): flat surface — solid tint fills + hairline focus only,
 * never glass. The today ring is a solid accent border. Out-month context
 * days render at 40% opacity yet remain fully interactive: tapping ALWAYS
 * targets their true date, never the visual position.
 */
export const DayCell = memo(function DayCell({
  isoDate,
  dayNumber,
  inMonth,
  isToday,
  totalLabel,
  totalExactLabel,
  heatClassName,
  billDots,
  onSelect,
}: DayCellProps) {
  const spokenTotal = totalExactLabel ?? totalLabel;
  return (
    <button
      type="button"
      data-testid="day-cell"
      data-iso-date={isoDate}
      data-in-month={inMonth ? "true" : "false"}
      data-today={isToday ? "true" : undefined}
      onClick={() => onSelect(isoDate)}
      aria-label={`${isoDate}${spokenTotal ? `, spent ${spokenTotal}` : ", no spending"}`}
      className={cn(
        // ~46px square on a 390pt viewport — comfortably ≥44pt (PRD §8.4).
        "relative flex aspect-square min-h-11 min-w-11 flex-col items-stretch justify-between rounded-lg p-1 text-left transition-colors",
        heatClassName,
        !inMonth && "opacity-40",
        isToday &&
          "ring-2 ring-accent ring-offset-0 outline-none focus-visible:ring-2"
      )}
    >
      <span
        className={cn(
          "text-[11px] font-bold leading-none",
          isToday ? "text-accent" : "text-text-secondary"
        )}
      >
        {dayNumber}
      </span>

      {billDots !== undefined && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-1 bottom-3 flex items-center justify-center gap-1"
        >
          {billDots.colors.map((color, index) => (
            <span
              key={index}
              className="h-1 w-1 rounded-full shadow-xs"
              style={{ backgroundColor: color }}
            />
          ))}
          {billDots.overflow > 0 && (
            <span className="text-[8px] font-semibold leading-none text-text-secondary tabular">
              +{billDots.overflow}
            </span>
          )}
        </span>
      )}

      {billDots?.hasOverdue && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full ring-1 ring-card"
          style={{ backgroundColor: "var(--tint-coral-fg)" }}
        />
      )}

      <span
        className={cn(
          "self-end text-right text-[10px] leading-none text-text-primary",
          totalLabel === null
            ? "text-text-secondary/50 font-normal"
            : "font-semibold",
          "tabular currency-sensitive"
        )}
      >
        {totalLabel ?? "—"}
      </span>
    </button>
  );
});
