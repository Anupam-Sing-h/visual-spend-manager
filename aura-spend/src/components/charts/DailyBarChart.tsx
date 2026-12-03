"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatCents, type SupportedCurrency } from "@/utils/money";
import {
  buildDailyBarSummary,
  ChartA11ySummary,
  ChartDataTable,
} from "./ChartA11y";
import { formatChartTooltip } from "./chartDate";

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
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const pointerStartRef = useRef<{
    x: number;
    prevActive: number | null;
    moved: boolean;
  } | null>(null);
  const lastPointerUpAtRef = useRef(0);
  const firstIso = points[0]?.isoDate ?? "";

  useEffect(() => {
    setActiveIdx(null);
  }, [firstIso]);

  const maxCents = useMemo(() => {
    const highest = Math.max(...points.map((p) => p.cents), avgCents, 100);
    return Math.ceil(highest * 1.15); // 15% headroom
  }, [points, avgCents]);

  const avgY = CHART_HEIGHT - (avgCents / maxCents) * CHART_HEIGHT;

  const n = points.length;
  const gap = n > 1 ? (WIDTH - n * BAR_WIDTH) / (n + 1) : 0;

  const getIndexFromClientX = useCallback(
    (clientX: number): number | null => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || n === 0) return null;
      const relX = clientX - rect.left;
      const svgX = (relX / rect.width) * WIDTH;
      let closestIdx = 0;
      let closestDist = Infinity;
      points.forEach((_, idx) => {
        const barCenterX = gap + idx * (BAR_WIDTH + gap) + BAR_WIDTH / 2;
        const dist = Math.abs(svgX - barCenterX);
        if (dist < closestDist) {
          closestDist = dist;
          closestIdx = idx;
        }
      });
      return closestIdx;
    },
    [points, gap, n]
  );

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    isDraggingRef.current = true;
    lastPointerUpAtRef.current = 0;
    pointerStartRef.current = {
      x: e.clientX,
      prevActive: activeIdx,
      moved: false,
    };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    const idx = getIndexFromClientX(e.clientX);
    if (idx !== null) setActiveIdx(idx);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    e.stopPropagation();
    if (
      pointerStartRef.current &&
      Math.abs(e.clientX - pointerStartRef.current.x) > 4
    ) {
      pointerStartRef.current.moved = true;
    }
    const idx = getIndexFromClientX(e.clientX);
    if (idx !== null) setActiveIdx(idx);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    isDraggingRef.current = false;
    (e.currentTarget as Element).releasePointerCapture?.(e.pointerId);
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (start) {
      if (!start.moved) {
        const idx = getIndexFromClientX(e.clientX);
        if (idx !== null && start.prevActive === idx) {
          setActiveIdx(null);
        }
      }
      // Guard the trailing browser click task (which runs after microtasks
      // drain) from undoing the selection handled by pointerDown/pointerUp.
      lastPointerUpAtRef.current = Date.now();
    }
  };

  const onPointerCancel = () => {
    isDraggingRef.current = false;
    pointerStartRef.current = null;
    lastPointerUpAtRef.current = 0;
  };

  // #42 follow-up 5: the summary carries every day and amount so the
  // chart's own text equivalent is complete, not just the average.
  const a11ySummary = buildDailyBarSummary(
    ariaLabel,
    points,
    avgCents,
    currency
  );

  const activePoint = activeIdx !== null ? points[activeIdx] ?? null : null;

  return (
    <div
      ref={containerRef}
      className="relative w-full max-w-full overflow-hidden select-none touch-none"
      data-testid={testId}
      data-no-swipe="true"
      style={{ touchAction: "none", userSelect: "none", WebkitUserSelect: "none" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <svg
        role="img"
        aria-label={a11ySummary}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="mx-auto block w-full text-text-secondary cursor-pointer"
        style={{ overflow: "visible", touchAction: "none" }}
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
          const isSelected = activeIdx === index;

          return (
            <g
              key={point.isoDate}
              data-testid={`${testId}-bar-${index}`}
              onClick={() => {
                if (Date.now() - lastPointerUpAtRef.current < 150) {
                  lastPointerUpAtRef.current = 0;
                  return;
                }
                setActiveIdx((prev) => (prev === index ? null : index));
              }}
              className="cursor-pointer"
            >
              {/* Invisible touch-expansion hit area */}
              <rect
                x={x - 4}
                y={0}
                width={BAR_WIDTH + 8}
                height={HEIGHT}
                fill="transparent"
              />
              <rect
                x={x}
                y={y}
                width={BAR_WIDTH}
                height={barH}
                rx={4}
                /* P2-05: mounts from 0 (scaleY around its own base);
                   30 ms stagger capped at 8. Hit area above is untouched. */
                className={
                  isSelected
                    ? "chart-svg-bar fill-accent stroke-white stroke-2"
                    : isAboveAvg
                    ? "chart-svg-bar fill-accent transition-colors hover:brightness-110"
                    : "chart-svg-bar fill-accent/35 transition-colors hover:fill-accent/55"
                }
                style={{ animationDelay: `${Math.min(index, 7) * 30}ms` }}
              />
              <text
                x={x + BAR_WIDTH / 2}
                y={HEIGHT - 6}
                textAnchor="middle"
                className={
                  isSelected
                    ? "fill-text-primary text-[11px] font-bold"
                    : "fill-text-secondary text-[11px] font-medium"
                }
              >
                {point.dayLabel}
              </text>
            </g>
          );
        })}
      </svg>

      {activePoint ? (
        <div
          role="status"
          aria-live="polite"
          data-testid={`${testId}-bar-tooltip`}
          className="pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 rounded-card border border-hairline bg-card px-2.5 py-1 text-body font-medium tabular text-text-primary shadow-md"
        >
          {formatChartTooltip(activePoint.isoDate, activePoint.cents, currency)}
        </div>
      ) : null}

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
