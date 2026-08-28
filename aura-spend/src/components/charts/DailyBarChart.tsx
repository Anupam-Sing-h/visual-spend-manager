"use client";

import { useMemo } from "react";
import { formatCents, type SupportedCurrency } from "@/utils/money";
import { ChartA11ySummary, ChartDataTable } from "./ChartA11y";

export interface DailyBarPoint {
  dayLabel: string; // e.g. "M", "T", "W"
  dateLabel: string; // e.g. "Aug 25"
  isoDate: string;
  cents: number;
}

interface DailyBarChartProps {
  points: DailyBarPoint[];
  avgCents: number;
  currency?: SupportedCurrency;
  testId?: string;
  ariaLabel?: string;
}

const WIDTH = 320;
const HEIGHT = 140;
const BAR_WIDTH = 26;
const BOTTOM_MARGIN = 24;
const CHART_HEIGHT = HEIGHT - BOTTOM_MARGIN;

export function DailyBarChart({
  points,
  avgCents,
  currency = "USD",
  testId = "daily-bar-chart",
  ariaLabel = "Daily spending for the last 7 days",
}: DailyBarChartProps) {
  const maxCents = useMemo(() => {
    const highest = Math.max(...points.map((p) => p.cents), avgCents, 100);
    return Math.ceil(highest * 1.15); // 15% headroom
  }, [points, avgCents]);

  const avgY = CHART_HEIGHT - (avgCents / maxCents) * CHART_HEIGHT;

  const n = points.length;
  const gap = n > 1 ? (WIDTH - n * BAR_WIDTH) / (n + 1) : 0;

  const a11ySummary = `${ariaLabel}. Average daily spend is ${formatCents(
    avgCents,
    currency
  )}/day.`;

  return (
    <div className="relative w-full max-w-full overflow-hidden" data-testid={testId}>
      <svg
        role="img"
        aria-label={a11ySummary}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="mx-auto block w-full text-text-secondary"
        style={{ overflow: "visible" }}
      >
        {/* Average dashed guideline */}
        {avgCents > 0 && avgY > 0 && avgY < CHART_HEIGHT && (
          <g data-testid={`${testId}-avg-line`}>
            <line
              x1={0}
              y1={avgY}
              x2={WIDTH}
              y2={avgY}
              stroke="var(--text-secondary)"
              strokeWidth={1}
              strokeDasharray="3 3"
              opacity={0.5}
            />
            <text
              x={WIDTH - 2}
              y={avgY - 4}
              textAnchor="end"
              className="fill-text-secondary text-[9px] font-medium tracking-tight"
            >
              AVG {formatCents(avgCents, currency)}
            </text>
          </g>
        )}

        {/* Vertical bars */}
        {points.map((point, index) => {
          const x = gap + index * (BAR_WIDTH + gap);
          const barH = Math.max(3, (point.cents / maxCents) * CHART_HEIGHT);
          const y = CHART_HEIGHT - barH;
          const isAboveAvg = point.cents >= avgCents && avgCents > 0;

          return (
            <g key={point.isoDate} data-testid={`${testId}-bar-${index}`}>
              <rect
                x={x}
                y={y}
                width={BAR_WIDTH}
                height={barH}
                rx={4}
                className={
                  isAboveAvg
                    ? "fill-accent transition-colors"
                    : "fill-accent/35 transition-colors"
                }
              />
              <text
                x={x + BAR_WIDTH / 2}
                y={HEIGHT - 6}
                textAnchor="middle"
                className="fill-text-secondary text-[11px] font-medium"
              >
                {point.dayLabel}
              </text>
            </g>
          );
        })}
      </svg>

      <ChartA11ySummary summary={a11ySummary} testId={`${testId}-a11y-summary`} />
      <ChartDataTable
        caption={a11ySummary}
        headers={["Date", "Day", "Amount"]}
        rows={points.map((p) => [
          p.isoDate,
          p.dayLabel,
          formatCents(p.cents, currency),
        ])}
        testId={`${testId}-a11y-table`}
      />
    </div>
  );
}
