import type { SupportedCurrency } from "@/utils/money";
import { formatCents } from "@/utils/money";
import type { DonutSegment } from "./DonutChart";
import type { CumulativePoint } from "@/utils/reportAggregates";

/**
 * Chart accessibility pack (S05-T11 · TECH §15 accessibility clause ·
 * PRD §8.4).
 *
 * Every chart exposes `role="img"` + `aria-label` auto-generated summary
 * plus a visually-hidden data table that mirrors visible data EXACTLY —
 * drift is a regression (T11 drift-prevention tests compare DOM table to
 * props). Keyboard navigation is on the owning sections (tablist, segment
 * buttons, scrub overlay) — this module owns the string builders.
 */

export function ChartA11ySummary({
  summary,
  testId,
}: {
  summary: string;
  testId?: string;
}) {
  return (
    <div
      className="sr-only"
      role="note"
      data-testid={testId}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "1px",
        height: "1px",
        padding: 0,
        margin: "-1px",
        overflow: "hidden",
        clip: "rect(0, 0, 0, 0)",
        clipPath: "inset(50%)",
        whiteSpace: "normal",
        wordBreak: "break-all",
        border: 0,
        pointerEvents: "none",
      }}
    >
      {summary}
    </div>
  );
}

export function ChartDataTable({
  caption,
  headers,
  rows,
  testId,
}: {
  caption: string;
  headers: string[];
  rows: string[][];
  testId?: string;
}) {
  return (
    <div
      className="sr-only"
      data-testid={testId}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "1px",
        height: "1px",
        padding: 0,
        margin: "-1px",
        overflow: "hidden",
        clip: "rect(0, 0, 0, 0)",
        clipPath: "inset(50%)",
        border: 0,
        pointerEvents: "none",
      }}
    >
      <table style={{ width: "1px", tableLayout: "fixed" }}>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---- Summary builders (pure, unit-tested) ----

export function buildDonutSummary(
  monthLabel: string,
  segments: DonutSegment[],
  totalCents: number,
  currency: SupportedCurrency
): string {
  if (totalCents <= 0 || segments.length === 0) {
    return `${monthLabel}: No expenses`;
  }
  const parts = segments.map((seg) => {
    const pct = ((seg.cents / totalCents) * 100).toFixed(1);
    return `${seg.name} ${pct}% (${formatCents(seg.cents, currency)})`;
  });
  return `${monthLabel}: ${parts.join(", ")} — Total ${formatCents(totalCents, currency)}`;
}

export function buildGaugeSummary(
  monthLabel: string,
  ratio: number,
  projectedCents: number,
  capCents: number | null,
  currency: SupportedCurrency
): string {
  if (capCents === null || capCents <= 0) {
    return `${monthLabel}: No budget set`;
  }
  const pct = Math.round(ratio * 100);
  return `${monthLabel}: Projected ${formatCents(projectedCents, currency)} is ${pct}% of ${formatCents(capCents, currency)} cap`;
}

export function buildCumulativeSummary(
  monthLabel: string,
  series: CumulativePoint[],
  capCents: number | null | undefined,
  currency: SupportedCurrency
): string {
  const last = series[series.length - 1];
  const total = last ? formatCents(last.cumulativeCents, currency) : formatCents(0, currency);
  const capPart = capCents ? `, ceiling ${formatCents(capCents, currency)}` : "";
  return `${monthLabel}: ${series.length} days, cumulative ${total}${capPart}`;
}

export function buildVelocitySummary(
  monthLabel: string,
  weekdayAvgCents: number,
  weekendAvgCents: number,
  peakDays: Array<{ isoDate: string; cents: number }>,
  currency: SupportedCurrency
): string {
  const weekday = formatCents(weekdayAvgCents, currency);
  const weekend = formatCents(weekendAvgCents, currency);
  const peakPart =
    peakDays.length > 0
      ? ` — Peak ${peakDays[0]!.isoDate} ${formatCents(peakDays[0]!.cents, currency)}`
      : "";
  return `${monthLabel}: Weekday ${weekday}/day, weekend ${weekend}/day${peakPart}`;
}

/**
 * #42 follow-up 5: the daily bar chart's own text equivalent carries every
 * day and amount, not just the average — a screen reader entering the
 * graphic hears the full series. Structural props keep this pure and free
 * of an import cycle with the chart that renders it.
 */
export function buildDailyBarSummary(
  ariaLabel: string,
  points: Array<{ dateLabel: string; cents: number }>,
  avgCents: number,
  currency: SupportedCurrency
): string {
  const base = `${ariaLabel}. Average daily spend is ${formatCents(avgCents, currency)}/day.`;
  if (points.length === 0) {
    return `${base} No daily amounts.`;
  }
  const values = points
    .map((p) => `${p.dateLabel} ${formatCents(p.cents, currency)}`)
    .join("; ");
  return `${base} ${values}.`;
}
