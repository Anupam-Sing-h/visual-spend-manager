"use client";

import { formatCents, type SupportedCurrency } from "@/utils/money";
import { cn } from "@/lib/cn";
import { isV2Theme } from "@/lib/theme-config";
import { useThemeStore } from "@/stores/useThemeStore";
import { ChartA11ySummary, ChartDataTable, buildVelocitySummary } from "./ChartA11y";

/**
 * VelocityBars — weekday (Mon–Fri) vs weekend (Sat–Sun) average spend
 * comparison bars with transform: scaleY animation and tabular amounts (I16).
 */
export type VelocityBucketId = "weekday" | "weekend";

interface VelocityBarsProps {
  weekdayAvgCents: number;
  weekendAvgCents: number;
  activeBucket: VelocityBucketId | null;
  onSelect: (bucket: VelocityBucketId | null) => void;
  currency: SupportedCurrency;
  monthLabel?: string;
  peakDays?: Array<{ isoDate: string; cents: number }>;
  testId?: string;
}

export function VelocityBars({
  weekdayAvgCents,
  weekendAvgCents,
  activeBucket,
  onSelect,
  currency,
  monthLabel,
  peakDays = [],
  testId = "velocity-bars",
}: VelocityBarsProps) {
  const maxAvg = Math.max(weekdayAvgCents, weekendAvgCents, 1);
  const weekdayScale = weekdayAvgCents / maxAvg;
  const weekendScale = weekendAvgCents / maxAvg;
  // P1-03 §5.5: v2 themes use the viz hues; legacy keeps blue-500/amber-500.
  const useViz = isV2Theme(useThemeStore((s) => s.theme));

    const Bar = ({
    id,
    label,
    avgCents,
    scale,
    staggerIndex,
    fillClass = "bg-accent",
    fillVar,
  }: {
    id: VelocityBucketId;
    label: string;
    avgCents: number;
    scale: number;
    /** Position in the mount stagger (P2-05: 30 ms steps). */
    staggerIndex: number;
    fillClass?: string;
    /** v2-themes-only viz fill (CSS var); overrides fillClass when set. */
    fillVar?: string;
  }) => {
    const isActive = activeBucket === id;
    return (
      <button
        type="button"
        aria-pressed={isActive}
        data-testid={`${testId}-bar-${id}`}
        data-active={isActive ? "true" : "false"}
        onClick={() => onSelect(isActive ? null : id)}
        className={cn(
          "flex flex-1 min-w-0 flex-col items-center gap-1 sm:gap-2 rounded-card border p-2 sm:p-3 transition-all overflow-hidden select-none touch-none",
          isActive
            ? "border-accent bg-accent/10 ring-1 ring-accent"
            : "border-hairline bg-card/60 hover:bg-card"
        )}
      >
        <span className="text-[10px] min-[360px]:text-[11px] sm:text-label font-medium uppercase tracking-tight min-[360px]:tracking-wider text-text-secondary text-center leading-tight min-h-[26px] flex items-center justify-center">
          {label}
        </span>
        <span
          className="text-[12px] min-[360px]:text-[13px] sm:text-title font-semibold tabular text-text-primary text-center leading-tight"
          data-testid={`${testId}-value-${id}`}
        >
          {formatCents(avgCents, currency)}/day
        </span>
        <div
          aria-hidden="true"
          className="flex h-16 sm:h-20 w-full items-end justify-center overflow-hidden rounded-lg bg-hairline/60"
          data-testid={`${testId}-track-${id}`}
        >
          {/* P2-05: mounts from 0 (scaleY, transform-only); the final
              scale is the inline style, so the entrance never replays. */}
          <div
            data-testid={`${testId}-fill-${id}`}
            className={cn("chart-fill-y w-full transition-transform duration-500 rounded-t", fillClass)}
            style={{
              height: "100%",
              transform: `scaleY(${scale})`,
              transformOrigin: "bottom",
              animationDelay: `${Math.min(staggerIndex, 7) * 30}ms`,
              ...(fillVar ? { backgroundColor: fillVar } : null),
            }}
          />
        </div>
      </button>
    );
  };

  const summary = monthLabel
    ? buildVelocitySummary(monthLabel, weekdayAvgCents, weekendAvgCents, peakDays, currency)
    : `Weekday ${formatCents(weekdayAvgCents, currency)}/day, weekend ${formatCents(weekendAvgCents, currency)}/day`;

  return (
    <>
      <div
        data-testid={testId}
        data-no-swipe="true"
        role="group"
        aria-label={summary}
        className="flex gap-2 sm:gap-stack-gap select-none touch-none"
      >
        <Bar
          id="weekday"
          label="Weekday (Mon–Fri)"
          avgCents={weekdayAvgCents}
          scale={weekdayScale}
          staggerIndex={0}
          fillClass="bg-blue-500"
          fillVar={useViz ? "var(--viz-weekday)" : undefined}
        />
        <Bar
          id="weekend"
          label="Weekend (Sat–Sun)"
          avgCents={weekendAvgCents}
          scale={weekendScale}
          staggerIndex={1}
          fillClass="bg-amber-500"
          fillVar={useViz ? "var(--viz-weekend)" : undefined}
        />
      </div>
      <ChartA11ySummary summary={summary} testId={`${testId}-a11y-summary`} />
      <ChartDataTable
        caption={summary}
        headers={["Bucket", "Average"]}
        rows={[
          ["Weekday (Mon–Fri)", formatCents(weekdayAvgCents, currency)],
          ["Weekend (Sat–Sun)", formatCents(weekendAvgCents, currency)],
        ]}
        testId={`${testId}-a11y-table`}
      />
    </>
  );
}
