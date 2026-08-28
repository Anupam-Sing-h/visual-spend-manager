"use client";

import { formatCents, type SupportedCurrency } from "@/utils/money";
import { cn } from "@/lib/cn";
import { ChartA11ySummary, ChartDataTable, buildVelocitySummary } from "./ChartA11y";

/**
 * VelocityBars — weekday (Mon–Fri) vs weekend (Sat–Sun) average spend
 * paired bars (S05-T07 · PRD FR-RPT-03b · TECH §15 VelocityBars row).
 *
 * Bars animate height via transform: scaleY (compositor-friendly) with
 * tabular amounts (I16). Tap a bar → highlight linked peak-days entry
 * (parent wires the sync both directions).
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

  const Bar = ({
    id,
    label,
    avgCents,
    scale,
  }: {
    id: VelocityBucketId;
    label: string;
    avgCents: number;
    scale: number;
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
          "flex flex-1 flex-col items-center gap-2 rounded-card border p-2",
          isActive ? "border-accent bg-accent/10" : "border-hairline bg-card"
        )}
      >
        <span className="text-label uppercase text-text-secondary text-center truncate max-w-full">{label}</span>
        <span className="text-[13px] sm:text-body font-medium tabular text-text-primary text-center" data-testid={`${testId}-value-${id}`}>
          {formatCents(avgCents, currency)}/day
        </span>
        <div
          aria-hidden="true"
          className="flex h-20 w-full items-end justify-center overflow-hidden rounded bg-hairline"
          data-testid={`${testId}-track-${id}`}
        >
          <div
            data-testid={`${testId}-fill-${id}`}
            className="w-full bg-accent transition-transform duration-500"
            style={{
              height: "100%",
              transform: `scaleY(${scale})`,
              transformOrigin: "bottom",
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
        role="group"
        aria-label={summary}
        className="flex gap-stack-gap"
      >
        <Bar id="weekday" label="Weekday (Mon–Fri)" avgCents={weekdayAvgCents} scale={weekdayScale} />
        <Bar id="weekend" label="Weekend (Sat–Sun)" avgCents={weekendAvgCents} scale={weekendScale} />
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
