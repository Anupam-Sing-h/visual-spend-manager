"use client";

import { useMemo } from "react";
import type { Cents } from "@/types/models";
import { ChartA11ySummary, ChartDataTable, buildDonutSummary } from "./ChartA11y";
import { formatCents, type SupportedCurrency } from "@/utils/money";
import { VIZ_DIMMED_OPACITY, vizVarForRank } from "@/lib/chartPalette";
import { isV2Theme } from "@/lib/theme-config";
import { useThemeStore } from "@/stores/useThemeStore";

/**
 * DonutChart — interactive category distribution (S05-T04 · PRD FR-RPT-02 ·
 * TECH §15 DonutChart row · stitch da1c6014…).
 *
 * Pure SVG, stroke-dasharray segments, center total, segment pullout via
 * CSS transform along the bisector (compositor-friendly). Zero-spend months
 * render the documented empty-state ring — NEVER NaN paths. Tri-sync is
 * controlled: `activeId` + `onSelect` are owned by the reports shell store
 * so the segment, legend chip and ranked-list row share one id.
 */

const SIZE = 180;
const CX = 90;
const CY = 90;
const RADIUS = 60;
const STROKE = 28;
const PULLOUT = 4;
const CIRC = 2 * Math.PI * RADIUS;

export interface DonutSegment {
  id: string;
  name: string;
  cents: Cents;
  colorHex: string;
}

interface DonutChartProps {
  segments: DonutSegment[];
  totalCents: Cents;
  activeId: string | null;
  onSelect: (id: string | null) => void;
  centerLabel: string;
  centerSublabel?: string;
  ariaLabel: string;
  testId?: string;
  /** Optional month context for auto-generated a11y summary (T11). */
  monthLabel?: string;
  currency?: SupportedCurrency;
}

export function DonutChart({
  segments,
  totalCents,
  activeId,
  onSelect,
  centerLabel,
  centerSublabel,
  ariaLabel,
  testId = "donut-chart",
  monthLabel,
  currency = "USD",
}: DonutChartProps) {
  const layout = useMemo(() => {
    if (totalCents <= 0 || segments.length === 0) return [];
    let acc = 0;
    return segments.map((seg) => {
      const frac = seg.cents / totalCents;
      const len = frac * CIRC;
      const startAngle = -90 + (acc / CIRC) * 360;
      const bisector = startAngle + frac * 180;
      const rad = (bisector * Math.PI) / 180;
      const dx = Math.cos(rad) * PULLOUT;
      const dy = Math.sin(rad) * PULLOUT;
      const sharePct = (frac * 100).toFixed(1);
      const entry = {
        seg,
        frac,
        len,
        acc,
        bisector,
        dx,
        dy,
        sharePct,
      };
      acc += len;
      return entry;
    });
  }, [segments, totalCents]);

  const isEmpty = totalCents <= 0 || segments.length === 0;
  // P1-03 §5.5: v2 themes map rank → equal-lightness viz hues and dim
  // non-selected segments. Legacy themes keep per-category hexes untouched.
  const useViz = isV2Theme(useThemeStore((s) => s.theme));
  const a11ySummary = monthLabel
    ? buildDonutSummary(monthLabel, segments, totalCents, currency)
    : ariaLabel;

  return (
    <>
      <svg
        role="group"
        aria-label={a11ySummary}
        data-testid={testId}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="mx-auto block w-full max-w-[210px] aspect-square"
      >
      {/* Track / empty-state ring */}
      <circle
        cx={CX}
        cy={CY}
        r={RADIUS}
        fill="none"
        stroke="var(--hairline)"
        strokeWidth={STROKE}
        data-testid={`${testId}-track`}
      />
      {isEmpty ? null : (
        /* P2-05: sweep-in on first view (rotate + fade, transform-only);
           the empty-state ring is exempt. Segment geometry is untouched —
           the golden dash tests still assert final values. */
        <g className="chart-donut-in">
          {layout.map((entry, rank) => {
            const isActive = activeId === entry.seg.id;
            const translate = isActive
              ? `translate(${entry.dx} ${entry.dy})`
              : undefined;
            const dimmed = useViz && activeId !== null && !isActive;
            return (
              <g
                key={entry.seg.id}
                data-testid={`donut-segment-wrap-${entry.seg.id}`}
                transform={translate}
              >
                <circle
                  cx={CX}
                  cy={CY}
                  r={RADIUS}
                  fill="none"
                  stroke={useViz ? undefined : entry.seg.colorHex}
                  style={useViz ? { stroke: vizVarForRank(rank), opacity: dimmed ? VIZ_DIMMED_OPACITY : 1 } : undefined}
                  strokeWidth={STROKE}
                  strokeDasharray={`${entry.len} ${CIRC}`}
                  strokeDashoffset={-entry.acc}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isActive}
                  aria-label={`${entry.seg.name} ${entry.sharePct}%`}
                  data-testid={`donut-segment-${entry.seg.id}`}
                  data-share-frac={entry.frac}
                  data-len={entry.len}
                  onClick={() => onSelect(isActive ? null : entry.seg.id)}
                  onMouseEnter={() => onSelect(entry.seg.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelect(isActive ? null : entry.seg.id);
                    }
                    if (event.key === "Escape") {
                      onSelect(null);
                    }
                  }}
                />
              </g>
            );
          })}
        </g>
      )}
      <text
        x={CX}
        y={isEmpty ? CY + 4 : CY - 2}
        textAnchor="middle"
        style={{
          fontSize:
            centerLabel.length > 11
              ? "12.5px"
              : centerLabel.length > 8
              ? "14px"
              : "16px",
        }}
        className="fill-current font-bold tabular tracking-tight text-text-primary"
        data-testid={`${testId}-center-label`}
      >
        {isEmpty ? "—" : centerLabel}
      </text>
      <text
        x={CX}
        y={CY + 14}
        textAnchor="middle"
        style={{ fontSize: "9px" }}
        className="fill-current uppercase font-semibold tracking-wider text-text-secondary"
        data-testid={`${testId}-center-sublabel`}
      >
        {isEmpty ? "No expenses" : (centerSublabel ?? "Total Outflow")}
      </text>
      </svg>
      <ChartA11ySummary summary={a11ySummary} testId={`${testId}-a11y-summary`} />
      <ChartDataTable
        caption={a11ySummary}
        headers={["Category", "Amount", "Share"]}
        rows={segments.map((seg) => [
          seg.name,
          formatCents(seg.cents, currency),
          totalCents > 0 ? `${((seg.cents / totalCents) * 100).toFixed(1)}%` : "—",
        ])}
        testId={`${testId}-a11y-table`}
      />
    </>
  );
}

export const DONUT_CONSTANTS = {
  SIZE,
  CX,
  CY,
  RADIUS,
  STROKE,
  PULLOUT,
  CIRC,
} as const;
