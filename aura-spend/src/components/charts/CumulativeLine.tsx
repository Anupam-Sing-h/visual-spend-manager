"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatCents, type SupportedCurrency } from "@/utils/money";
import type { CumulativePoint } from "@/utils/reportAggregates";
import { ChartA11ySummary, ChartDataTable, buildCumulativeSummary } from "./ChartA11y";
import { formatChartTooltip } from "./chartDate";

/**
 * CumulativeLine — MTD cumulative spend polyline vs dashed budget ceiling
 * with touch scrubber (S05-T06 · PRD FR-RPT-03a · TECH §15 CumulativeLine
 * row · stitch 2390ae6d…).
 *
 * Pure SVG, scrub interaction via pointer events on a transparent overlay
 * rect (touch-action: none so page scroll never competes). The projected-EOM
 * marker is an optional flag — parent decides whether to show it.
 */

const WIDTH = 300;
const HEIGHT = 120;

export interface CumulativeLineProps {
  series: CumulativePoint[];
  capCents?: number | null;
  showProjection?: boolean;
  projectedCents?: number;
  ariaLabel: string;
  currency: SupportedCurrency;
  monthLabel?: string;
  testId?: string;
}

export const CUMULATIVE_CONSTANTS = { WIDTH, HEIGHT } as const;

function maxScaleOf(
  series: CumulativePoint[],
  capCents: number | null | undefined,
  projectedCents: number | undefined
): number {
  const peak = series.length ? Math.max(...series.map((p) => p.cumulativeCents)) : 0;
  return Math.max(peak, capCents ?? 0, projectedCents ?? 0, 1);
}

export function CumulativeLine({
  series,
  capCents,
  showProjection = false,
  projectedCents,
  ariaLabel,
  currency,
  monthLabel,
  testId = "cumulative-line",
}: CumulativeLineProps) {
  const n = series.length;
  const maxScale = useMemo(
    () => maxScaleOf(series, capCents, showProjection ? projectedCents : undefined),
    [series, capCents, showProjection, projectedCents]
  );

  const points = useMemo(() => {
    if (n === 0) return "";
    return series
      .map((p, i) => {
        const x = n === 1 ? 0 : (i / (n - 1)) * WIDTH;
        const y = HEIGHT - (p.cumulativeCents / maxScale) * HEIGHT;
        return `${x},${y}`;
      })
      .join(" ");
  }, [series, maxScale, n]);

  const ceilingY =
    capCents !== null && capCents !== undefined
      ? HEIGHT - (capCents / maxScale) * HEIGHT
      : null;

  const projectedY =
    showProjection && projectedCents !== undefined && capCents !== null && capCents !== undefined
      ? HEIGHT - (projectedCents / maxScale) * HEIGHT
      : null;

  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const overlayRef = useRef<SVGRectElement>(null);
  const scrubbingRef = useRef(false);
  const dismissTimerRef = useRef<number | null>(null);

  const clearDismissTimer = useCallback(() => {
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearDismissTimer, [clearDismissTimer]);

  const indexFromClientX = useCallback(
    (clientX: number): number => {
      const rect = overlayRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || n === 0) return 0;
      const rel = (clientX - rect.left) / rect.width;
      return Math.max(0, Math.min(n - 1, Math.round(rel * (n - 1))));
    },
    [n]
  );

  const onPointerDown = useCallback(
    (event: React.PointerEvent<SVGRectElement>) => {
      event.stopPropagation();
      clearDismissTimer();
      scrubbingRef.current = true;
      (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
      setActiveIndex(indexFromClientX(event.clientX));
    },
    [clearDismissTimer, indexFromClientX]
  );
  const onPointerMove = useCallback(
    (event: React.PointerEvent<SVGRectElement>) => {
      if (!scrubbingRef.current) return;
      event.stopPropagation();
      setActiveIndex(indexFromClientX(event.clientX));
    },
    [indexFromClientX]
  );
  const onPointerUp = useCallback((event: React.PointerEvent<SVGRectElement>) => {
    event.stopPropagation();
    scrubbingRef.current = false;
    (event.currentTarget as Element).releasePointerCapture?.(event.pointerId);
    clearDismissTimer();
    dismissTimerRef.current = window.setTimeout(() => {
      dismissTimerRef.current = null;
      if (!scrubbingRef.current) {
        setActiveIndex(null);
      }
    }, 2000);
  }, [clearDismissTimer]);

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (n === 0) return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        clearDismissTimer();
        setActiveIndex((prev) => Math.min(n - 1, (prev ?? -1) + 1));
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        clearDismissTimer();
        setActiveIndex((prev) => Math.max(0, (prev ?? n) - 1));
      } else if (event.key === "Escape") {
        clearDismissTimer();
        setActiveIndex(null);
      }
    },
    [clearDismissTimer, n]
  );

  const activePoint = activeIndex !== null ? series[activeIndex] ?? null : null;
  const a11ySummary = monthLabel
    ? buildCumulativeSummary(monthLabel, series, capCents, currency)
    : ariaLabel;

  return (
    <div className="relative select-none touch-none" data-no-swipe="true">
      <svg
        role="img"
        aria-label={a11ySummary}
        data-testid={testId}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="block w-full"
        tabIndex={0}
        onKeyDown={onKeyDown}
      >
        {/* Ceiling */}
        {ceilingY !== null ? (
          <line
            x1={0}
            y1={ceilingY}
            x2={WIDTH}
            y2={ceilingY}
            stroke="var(--hairline)"
            strokeWidth={1}
            strokeDasharray="4 4"
            data-testid={`${testId}-ceiling`}
          />
        ) : null}
        {/* Polyline */}
        {points ? (
          <polyline
            points={points}
            fill="none"
            stroke="var(--accent-primary)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            data-testid={`${testId}-polyline`}
          />
        ) : null}
        {/* Projected-EOM marker (optional flag) */}
        {projectedY !== null ? (
          <circle
            cx={WIDTH}
            cy={projectedY}
            r={4}
            fill="var(--accent-primary)"
            stroke="var(--card-solid)"
            strokeWidth={2}
            data-testid={`${testId}-projected-marker`}
          />
        ) : null}
        {/* Scrubber: active day indicator */}
        {activePoint && activeIndex !== null ? (
          <g data-testid={`${testId}-scrub-indicator`}>
            <line
              x1={n === 1 ? 0 : (activeIndex / (n - 1)) * WIDTH}
              y1={0}
              x2={n === 1 ? 0 : (activeIndex / (n - 1)) * WIDTH}
              y2={HEIGHT}
              stroke="var(--text-secondary)"
              strokeWidth={1}
              strokeDasharray="2 2"
              opacity={0.6}
            />
            <circle
              cx={n === 1 ? 0 : (activeIndex / (n - 1)) * WIDTH}
              cy={HEIGHT - (activePoint.cumulativeCents / maxScale) * HEIGHT}
              r={4}
              fill="var(--accent-primary)"
              stroke="white"
              strokeWidth={2}
            />
          </g>
        ) : null}
        {/* Interaction overlay */}
        <rect
          ref={overlayRef}
          x={0}
          y={0}
          width={WIDTH}
          height={HEIGHT}
          fill="transparent"
          data-testid={`${testId}-scrub-overlay`}
          style={{ touchAction: "none", userSelect: "none", WebkitUserSelect: "none" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          onPointerLeave={() => {
            scrubbingRef.current = false;
            clearDismissTimer();
            setActiveIndex(null);
          }}
        />
      </svg>
      <div className="mt-2 flex items-center justify-between text-[11px] tabular text-text-secondary">
        <span>Day 1</span>
        <span>{capCents ? `Cap: ${formatCents(capCents, currency)}` : "No Cap"}</span>
        <span>Day {series.length || 30}</span>
      </div>
      {activePoint ? (
        <div
          role="status"
          aria-live="polite"
          data-testid={`${testId}-scrub-tooltip`}
          className="pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 rounded-card border border-hairline bg-card px-2.5 py-1 text-body font-medium tabular text-text-primary shadow-md"
        >
          {formatChartTooltip(
            activePoint.isoDate,
            activePoint.cumulativeCents,
            currency
          )}
        </div>
      ) : null}
      <ChartA11ySummary summary={a11ySummary} testId={`${testId}-a11y-summary`} />
      <ChartDataTable
        caption={a11ySummary}
        headers={["Date", "Cumulative"]}
        rows={series.map((p) => [p.isoDate, formatCents(p.cumulativeCents, currency)])}
        testId={`${testId}-a11y-table`}
      />
    </div>
  );
}
