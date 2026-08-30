"use client";

import { arcPath, clamp01, polarToCartesian, tickLine, type Point } from "./chartMath";
import {
  KPI_STATUS_CLASS,
  kpiUsageStatus,
  type KpiStatus,
} from "@/utils/projection";
import { cn } from "@/lib/cn";
import { ChartA11ySummary, ChartDataTable, buildGaugeSummary } from "./ChartA11y";
import { formatCents, type SupportedCurrency } from "@/utils/money";

/**
 * GaugeArc — 270° burn-rate projection gauge (S05-T03 · PRD FR-RPT-01 ·
 * TECH §15). Pure SVG, data-driven props, zero animation primitives — the
 * gauge is a static paint, so `prefers-reduced-motion` is respected
 * vacuously and asserted by test (no transition/animation attributes ever
 * rendered). Ratio > 1 clamps the ARC at 100% while the numeric label
 * keeps showing the TRUE value (over-budget honesty).
 *
 * Threshold semantics reuse the shared S03-T04 ladder (`kpiUsageStatus`) —
 * no duplicate math: <75% ok · 75–99% warn (amber) · ≥100% over (coral).
 */

const SIZE = 180;
const CX = 90;
const CY = 90;
const RADIUS = 70;
const STROKE = 12;
const START_DEG = 135;
const SWEEP_DEG = 270;
const TICK_INNER = RADIUS - 6;
const TICK_OUTER = RADIUS + 6;

export interface GaugeGeometry {
  clampedRatio: number;
  trackPath: string;
  valuePath: string;
  tick75: { from: Point; to: Point };
  tick100: { from: Point; to: Point };
}

/**
 * Pure geometry — exported for golden tests. `ratio` is a display-domain
 * float (used ÷ cap); the value arc clamps at the full 270° sweep.
 */
export function gaugeGeometry(ratio: number): GaugeGeometry {
  const clampedRatio = clamp01(ratio);
  const endAngle = START_DEG + clampedRatio * SWEEP_DEG;
  return {
    clampedRatio,
    trackPath: arcPath(CX, CY, RADIUS, START_DEG, START_DEG + SWEEP_DEG),
    valuePath: arcPath(CX, CY, RADIUS, START_DEG, endAngle),
    tick75: tickLine(CX, CY, TICK_INNER, TICK_OUTER, START_DEG + 0.75 * SWEEP_DEG),
    tick100: tickLine(CX, CY, TICK_INNER, TICK_OUTER, START_DEG + SWEEP_DEG),
  };
}

export function gaugeStatus(ratio: number): KpiStatus {
  // Integer-scaled reuse of the shared ladder (used·100 vs cap·100 with
  // cap = 100) — identical boundaries, zero duplicated threshold math.
  return kpiUsageStatus(Math.round(ratio * 100), 100);
}

interface GaugeArcProps {
  /** used ÷ cap as a display-domain ratio (≥ 0; > 1 clamps the arc). */
  ratio: number;
  /** TRUE formatted percent for the center label, e.g. "128%". */
  label: string;
  sublabel?: string;
  ariaLabel: string;
  testId?: string;
  monthLabel?: string;
  projectedCents?: number;
  capCents?: number | null;
  currency?: SupportedCurrency;
}

export function GaugeArc({
  ratio,
  label,
  sublabel,
  ariaLabel,
  testId = "gauge-arc",
  monthLabel,
  projectedCents,
  capCents,
  currency = "USD",
}: GaugeArcProps) {
  const geo = gaugeGeometry(ratio);
  const status = gaugeStatus(ratio);
  const a11ySummary =
    monthLabel && projectedCents !== undefined && capCents !== undefined
      ? buildGaugeSummary(monthLabel, ratio, projectedCents, capCents, currency)
      : ariaLabel;

  return (
    <>
      <svg
        role="img"
        aria-label={a11ySummary}
        data-testid={testId}
        viewBox={`0 0 ${SIZE} ${SIZE - 30}`}
        className="mx-auto block w-full max-w-[200px] text-text-secondary"
      >
      <path
        d={geo.trackPath}
        fill="none"
        stroke="var(--hairline)"
        strokeWidth={STROKE}
        strokeLinecap="round"
        data-testid={`${testId}-track`}
      />
      {geo.valuePath !== "" ? (
        <path
          d={geo.valuePath}
          fill="none"
          className={cn(KPI_STATUS_CLASS[status], "transition-colors")}
          stroke="currentColor"
          strokeWidth={STROKE}
          strokeLinecap="round"
          data-testid={`${testId}-value`}
        />
      ) : null}
      <line
        x1={geo.tick75.from.x}
        y1={geo.tick75.from.y}
        x2={geo.tick75.to.x}
        y2={geo.tick75.to.y}
        stroke="var(--tint-amber-fg)"
        strokeWidth={2}
        strokeLinecap="round"
        data-testid={`${testId}-tick-75`}
      />
      <line
        x1={geo.tick100.from.x}
        y1={geo.tick100.from.y}
        x2={geo.tick100.to.x}
        y2={geo.tick100.to.y}
        stroke="var(--tint-coral-fg)"
        strokeWidth={2}
        strokeLinecap="round"
        data-testid={`${testId}-tick-100`}
      />
      <text
        x={CX}
        y={CY - 2}
        textAnchor="middle"
        style={{ fontSize: "22px" }}
        className={cn("fill-current font-bold tabular tracking-tight", KPI_STATUS_CLASS[status])}
        data-testid={`${testId}-label`}
      >
        {label}
      </text>
      {sublabel !== undefined ? (
        <text
          x={CX}
          y={CY + 15}
          textAnchor="middle"
          style={{ fontSize: sublabel.length > 18 ? "9px" : "10.5px" }}
          className="fill-current uppercase font-medium tracking-wider text-text-secondary"
          data-testid={`${testId}-sublabel`}
        >
          {sublabel}
        </text>
      ) : null}
      </svg>
      <ChartA11ySummary summary={a11ySummary} testId={`${testId}-a11y-summary`} />
      <ChartDataTable
        caption={a11ySummary}
        headers={["Metric", "Value"]}
        rows={[
          ["Ratio", `${Math.round(ratio * 100)}%`],
          ["Projected", projectedCents !== undefined ? formatCents(projectedCents, currency) : "—"],
          ["Cap", capCents ? formatCents(capCents, currency) : "—"],
        ]}
        testId={`${testId}-a11y-table`}
      />
    </>
  );
}

/** Exposed for tests asserting tick geometry without re-deriving angles. */
export const GAUGE_CONSTANTS = {
  CX,
  CY,
  RADIUS,
  STROKE,
  START_DEG,
  SWEEP_DEG,
  TICK_INNER,
  TICK_OUTER,
} as const;

export function gaugePoint(angleDeg: number, radius: number): Point {
  return polarToCartesian(CX, CY, radius, angleDeg);
}
