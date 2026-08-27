import type {
  CategoryTreeItem,
  Cents,
  Transaction,
  UUID,
} from "@/types/models";
import { daysInYearMonth } from "./projection";

/**
 * Report aggregation selectors (S05-T02 · PRD FR-RPT-01/04 · TECH §15).
 *
 * PURE integer-cents math over live month data — the Overview section, the
 * Trends sections and (via the same live hooks) the calendar KPI all read
 * from these selectors, so report figures reconcile to the S02 storage
 * truth by construction (one computation, no duplicate math).
 *
 * Conventions locked here and consumed downstream:
 *  - Income and expense are summed separately; `transfer` rows never enter
 *    either ladder (they move money between the user's own pockets).
 *  - Tombstoned rows are skipped defensively (live hooks already filter).
 *  - Shares are integers in basis points (1 bp = 0.01%) — no float ever
 *    crosses a test or storage boundary; bp is a DISPLAY-domain rounding of
 *    the exact rational cents/total and independent rows need not sum to
 *    exactly 10 000.
 *  - Every ranking is deterministic: value desc → name asc → id asc.
 */

export interface MonthCashflow {
  incomeTotalCents: Cents;
  expenseTotalCents: Cents;
  /** income − expense (negative = deficit month). */
  netCents: Cents;
  /** net ÷ income in integer basis points; `null` when no income exists. */
  netSavingsRateBp: number | null;
}

export function computeMonthCashflow(
  transactions: readonly Transaction[]
): MonthCashflow {
  let incomeTotalCents = 0;
  let expenseTotalCents = 0;
  for (const tx of transactions) {
    if (tx.isDeleted) continue;
    if (tx.type === "income") incomeTotalCents += tx.amountCents;
    else if (tx.type === "expense") expenseTotalCents += tx.amountCents;
  }
  const netCents = incomeTotalCents - expenseTotalCents;
  return {
    incomeTotalCents,
    expenseTotalCents,
    netCents,
    netSavingsRateBp:
      incomeTotalCents > 0
        ? Math.round((netCents * 10_000) / incomeTotalCents)
        : null,
  };
}

export interface RankedCategory {
  categoryId: UUID;
  name: string;
  icon: string;
  colorHex: string;
  /** Bottom-up subtree spend for the month (exact integer cents). */
  totalCents: Cents;
  /** totalCents ÷ totalExpenseCents in integer basis points (rounded). */
  shareBp: number | null;
}

/**
 * Rank hydrated tree ROOTS (parent categories) by month spend — the same
 * rollups the donut, manager list and tree graph render from (S04-T01
 * shared fold; no second aggregation).
 */
export function rankTreeCategories(
  roots: readonly CategoryTreeItem[],
  totalExpenseCents: Cents,
  limit = 3
): RankedCategory[] {
  const ranked = [...roots]
    .map((root) => ({
      categoryId: root.id,
      name: root.name,
      icon: root.icon,
      colorHex: root.colorHex,
      totalCents: root.totalMonthlySpentCents,
    }))
    .sort(
      (a, b) =>
        b.totalCents - a.totalCents ||
        a.name.localeCompare(b.name) ||
        a.categoryId.localeCompare(b.categoryId)
    )
    .slice(0, limit);
  return ranked.map((entry) => ({
    ...entry,
    shareBp:
      totalExpenseCents > 0
        ? Math.round((entry.totalCents * 10_000) / totalExpenseCents)
        : null,
  }));
}

export interface PeakDay {
  isoDate: string;
  cents: Cents;
}

/**
 * Highest-spend day of the month from the shared daily-summary source
 * (repo `getDailySpendSummary` / `useLiveDailySpend`). Ties break to the
 * EARLIEST date. Empty month → `null`.
 */
export function computePeakDay(
  dailySpend: Readonly<Record<string, Cents>>
): PeakDay | null {
  let peak: PeakDay | null = null;
  for (const isoDate of Object.keys(dailySpend).sort()) {
    const cents = dailySpend[isoDate] ?? 0;
    if (cents <= 0) continue;
    if (peak === null || cents > peak.cents) peak = { isoDate, cents };
  }
  return peak;
}

/**
 * Mean daily burn = expenseTotal ÷ daysElapsed, rounded to whole cents.
 * Display-domain derivation (I01 untouched); `daysElapsed ≤ 0` (future
 * month) yields 0 — nothing observed, nothing averaged.
 */
export function computeDailyBurnCents(
  expenseTotalCents: Cents,
  daysElapsed: number
): Cents {
  if (!Number.isInteger(daysElapsed)) {
    throw new RangeError("daysElapsed must be an integer");
  }
  if (daysElapsed <= 0) return 0;
  return Math.round(expenseTotalCents / daysElapsed);
}

/** bp → signed percent string: `+34.4%` / `-12.0%` / `0.0%`. */
export function formatBpAsPercent(bp: number): string {
  const value = bp / 100;
  const magnitude = Math.abs(value).toFixed(1);
  if (bp > 0) return `+${magnitude}%`;
  if (bp < 0) return `-${magnitude}%`;
  return `${magnitude}%`;
}

export interface VelocityBuckets {
  weekdayAvgCents: Cents;
  weekendAvgCents: Cents;
  weekdayTotalCents: Cents;
  weekendTotalCents: Cents;
  weekdayDays: number;
  weekendDays: number;
}

export interface PeakDayEntry {
  isoDate: string;
  cents: Cents;
}

export interface CumulativePoint {
  isoDate: string;
  cumulativeCents: Cents;
}

/**
 * Weekday (Mon–Fri) vs weekend (Sat–Sun) bucket averages (S05-T07).
 *
 * Convention documented: weekday = Monday through Friday, weekend =
 * Saturday and Sunday — UTC day-of-week, matching the string-date
 * discipline used everywhere else (no local-time parsing).
 * Averages are integer-rounded cents per calendar day in the bucket
 * (zero-spend days count) — empty buckets degrade to 0, never null.
 */
export function computeVelocityBuckets(
  dailySpend: Readonly<Record<string, Cents>>,
  yearMonth: string
): VelocityBuckets {
  const daysInMonth = daysInYearMonth(yearMonth);
  const year = Number(yearMonth.slice(0, 4));
  const month = Number(yearMonth.slice(5, 7));
  let weekdayTotalCents = 0;
  let weekendTotalCents = 0;
  let weekdayDays = 0;
  let weekendDays = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const isoDate = `${yearMonth}-${String(day).padStart(2, "0")}`;
    const cents = dailySpend[isoDate] ?? 0;
    const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    const isWeekend = dow === 0 || dow === 6;
    if (isWeekend) {
      weekendTotalCents += cents;
      weekendDays += 1;
    } else {
      weekdayTotalCents += cents;
      weekdayDays += 1;
    }
  }
  return {
    weekdayAvgCents:
      weekdayDays > 0 ? Math.round(weekdayTotalCents / weekdayDays) : 0,
    weekendAvgCents:
      weekendDays > 0 ? Math.round(weekendTotalCents / weekendDays) : 0,
    weekdayTotalCents,
    weekendTotalCents,
    weekdayDays,
    weekendDays,
  };
}

/**
 * Top-N peak spend days (S05-T07): the N highest daily totals, ties break
 * to the earliest date, zeros excluded. Empty month → [].
 */
export function computePeakDays(
  dailySpend: Readonly<Record<string, Cents>>,
  limit = 5
): PeakDayEntry[] {
  const entries: PeakDayEntry[] = [];
  for (const [isoDate, cents] of Object.entries(dailySpend)) {
    if (cents > 0) entries.push({ isoDate, cents });
  }
  entries.sort(
    (a, b) => b.cents - a.cents || a.isoDate.localeCompare(b.isoDate)
  );
  return entries.slice(0, limit);
}

/**
 * MTD cumulative spend polyline series (S05-T06): every calendar day of the
 * month appears exactly once (zero-spend days carry the previous running
 * total), so the polyline has `daysInMonth` vertices and the fold is
 * exact integer math — no float accumulators.
 */
export function buildCumulativeSeries(
  dailySpend: Readonly<Record<string, Cents>>,
  yearMonth: string
): CumulativePoint[] {
  const daysInMonth = daysInYearMonth(yearMonth);
  const points: CumulativePoint[] = [];
  let cumulative = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const isoDate = `${yearMonth}-${String(day).padStart(2, "0")}`;
    cumulative += dailySpend[isoDate] ?? 0;
    points.push({ isoDate, cumulativeCents: cumulative });
  }
  return points;
}
