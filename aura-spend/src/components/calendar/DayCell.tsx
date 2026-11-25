"use client";

import { memo } from "react";
import { cn } from "@/lib/cn";
import { isV2Theme } from "@/lib/theme-config";
import { useThemeStore } from "@/stores/useThemeStore";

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
  /** Active (selected) day — always visibly ringed (P1-04). */
  selected?: boolean;
  /**
   * Log→land stamp (P1-05): monotonic marker of the expense that landed on
   * this date, or null. Drives the one-shot receive pulse (`data-just-logged`
   * stays on the cell for e2e; the keyed span remounts per log to replay).
   */
  receiveKey?: number | null;
  /**
   * Bloom coordinates (P1-07): grid row/column drive the diagonal stagger
   * via `--cell-row`/`--cell-col`. Mount-only CSS — data updates never
   * replay the bloom.
   */
  bloomRow?: number;
  bloomCol?: number;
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
 * never glass. Out-month context days stay fully interactive: tapping ALWAYS
 * targets their true date, never the visual position. Legacy themes dim them
 * at 40% opacity; v2 palettes keep full-contrast ink with a weight cue (#42
 * a11y sweep — dimmed secondary misses AA on the light palettes).
 *
 * P1-04 (F20 · v2 themes only): today is a filled accent disc behind the
 * number (Apple Calendar pattern) instead of an accent ring that competes
 * with heat tints; the selected day carries a hairline ring so `activeDate`
 * is always visible. Legacy themes keep the frozen today ring.
 */
export const DayCell = memo(function DayCell({
  isoDate,
  dayNumber,
  inMonth,
  isToday,
  selected = false,
  receiveKey = null,
  bloomRow = 0,
  bloomCol = 0,
  totalLabel,
  totalExactLabel,
  heatClassName,
  billDots,
  onSelect,
}: DayCellProps) {
  const spokenTotal = totalExactLabel ?? totalLabel;
  // v2-only restyle; legacy rendering is frozen byte-identical.
  const v2 = isV2Theme(useThemeStore((s) => s.theme));
  const showDisc = v2 && isToday;
  return (
    <button
      type="button"
      data-testid="day-cell"
      data-iso-date={isoDate}
      data-in-month={inMonth ? "true" : "false"}
      data-today={isToday ? "true" : undefined}
      data-selected={selected ? "true" : undefined}
      data-just-logged={receiveKey !== null ? "true" : undefined}
      onClick={() => onSelect(isoDate)}
      aria-label={`${isoDate}${spokenTotal ? `, spent ${spokenTotal}` : ", no spending"}`}
      style={{ "--cell-row": bloomRow, "--cell-col": bloomCol } as React.CSSProperties}
      className={cn(
        // ~46px square on a 390pt viewport — comfortably ≥44pt (PRD §8.4).
        "heat-bloom relative flex aspect-square min-h-11 min-w-11 flex-col items-stretch justify-between rounded-lg p-1 text-left transition-colors",
        heatClassName,
        // #42: v2 palettes cannot dim the cell below AA (porcelain secondary
        // holds only 4.69:1 on canvas at full ink), so the out-month recessed
        // cue is the number's weight, not 40% opacity. Legacy stays frozen.
        !inMonth && !v2 && "opacity-40",
        v2 && selected && "ring-1 ring-hairline ring-offset-0 outline-none",
        v2 && "focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-0",
        !v2 &&
          isToday &&
          "ring-2 ring-accent ring-offset-0 outline-none focus-visible:ring-2"
      )}
    >
      <span
        className={cn(
          "text-[11px] leading-none",
          v2 && !inMonth && !isToday ? "font-medium" : "font-bold",
          showDisc
            ? "flex h-6 w-6 items-center justify-center rounded-full bg-accent font-semibold text-on-accent"
            : isToday
              ? "text-accent"
              : "text-text-secondary"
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

      {receiveKey !== null && (
        <span
          key={receiveKey}
          aria-hidden="true"
          className="cell-receive"
        />
      )}
    </button>
  );
});
