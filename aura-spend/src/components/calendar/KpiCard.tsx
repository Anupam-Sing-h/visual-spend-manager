"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Pencil } from "lucide-react";
import {
  useLiveBudgetForMonth,
  useLiveDailySpend,
  useLiveSettings,
} from "@/services/storage/live";
import { Money } from "@/components/common/Money";
import { useRollingNumber } from "@/hooks/useRollingNumber";
import { useHapticFeedback } from "@/hooks/useHapticFeedback";
import { useAppStore } from "@/stores/useAppStore";
import {
  daysElapsedFor,
  daysInYearMonth,
  KPI_STATUS_CLASS,
  kpiUsageStatus,
  projectEom,
} from "@/utils/projection";
import { cn } from "@/lib/cn";

interface KpiCardProps {
  yearMonth: string;
  todayIso: string;
}

/**
 * Device-level UI preference (RC6-04): the card boots COLLAPSED into the
 * slim summary banner on fresh installs, freeing the month grid viewport;
 * an explicit user toggle persists across sessions. Stored as an explicit
 * "collapsed" | "expanded" string — absence means collapsed (the default).
 * localStorage-only on purpose: viewport chrome is per-device, not profile
 * data, so it stays out of the Dexie schema and the encrypted vault.
 */
export const KPI_COLLAPSED_KEY = "auraspend-kpi-collapsed";

function readCollapsedInitial(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(KPI_COLLAPSED_KEY) !== "expanded";
  } catch {
    return true; // private mode: fall back to the collapsed default
  }
}

/**
 * Month-at-a-glance KPI card (PRD FR-CAL-05 · stitch weekly-budget card
 * promoted to the month scope): Spent MTD · Remaining · Projected EOM.
 * Supports interactive collapse into a slim summary banner to free up
 * vertical viewport on smaller mobile screens.
 *
 * Status ladder (exact boundaries proven in projection.test.ts):
 * usage <75% ok · ≥75% amber · ≥100% coral. Flat material only (I18);
 * figures are integer-cent derived with tabular numerals (I01/I16).
 * The SAME selectors feed Sprint-05's overview so the two views can never
 * disagree on "Spent".
 */
export function KpiCard({ yearMonth, todayIso }: KpiCardProps) {
  const [isCollapsed, setIsCollapsed] = useState(readCollapsedInitial);

  function setCollapsed(next: boolean): void {
    setIsCollapsed(next);
    try {
      window.localStorage.setItem(
        KPI_COLLAPSED_KEY,
        next ? "collapsed" : "expanded"
      );
    } catch {
      // private mode: the toggle still works for this session
    }
  }
  const dailySpend = useLiveDailySpend(yearMonth);
  const budget = useLiveBudgetForMonth(yearMonth);
  const settings = useLiveSettings();

  const currency = settings?.currencyCode ?? "USD";
  // P2-09: the over-budget chip opens the quick-adjust sheet. Store only
  // (month key travels with the open action; entities stay in the repo).
  const openOverspend = useAppStore((s) => s.openOverspend);
  // P2-10: the chip tap ticks like every other Tier-1 trigger.
  const haptics = useHapticFeedback();

  const spentCents = useMemo(() => {
    if (!dailySpend) return null;
    let sum = 0;
    for (const key of Object.keys(dailySpend)) sum += dailySpend[key] as number;
    return sum;
  }, [dailySpend]);

  const capCents = budget && budget.totalBudgetCapCents > 0 ? budget.totalBudgetCapCents : null;

  const projectedCents = useMemo(() => {
    if (spentCents === null) return null;
    const dim = daysInYearMonth(yearMonth);
    const elapsed = daysElapsedFor(yearMonth, todayIso, dim);
    return projectEom(spentCents, elapsed, dim);
  }, [spentCents, yearMonth, todayIso]);

  const spentStatus =
    spentCents === null ? "ok" : kpiUsageStatus(spentCents, capCents);
  const projectedStatus =
    projectedCents === null ? "ok" : kpiUsageStatus(projectedCents, capCents);

  const remainingDays = useMemo(() => {
    const dim = daysInYearMonth(yearMonth);
    const elapsed = daysElapsedFor(yearMonth, todayIso, dim);
    return Math.max(1, dim - elapsed + 1);
  }, [yearMonth, todayIso]);

  const dailyAllowanceCents = useMemo(() => {
    if (capCents === null || spentCents === null) return null;
    const remaining = capCents - spentCents;
    if (remaining <= 0) return 0;
    return Math.round(remaining / remainingDays);
  }, [capCents, spentCents, remainingDays]);

  const usedPercent =
    spentCents !== null && capCents !== null && capCents > 0
      ? Math.min(100, Math.round((spentCents / capCents) * 100))
      : null;
  // P2-05: the TRUE percent (unclamped) drives the overflow mark + truthful
  // aria; the track itself still fills to at most 100%.
  const usedTruePercent =
    spentCents !== null && capCents !== null && capCents > 0
      ? Math.round((spentCents / capCents) * 100)
      : null;

  // P0-05: concrete money beats a clamped percent. "₹518 over" / "₹12,400 left".
  const leftCents =
    capCents !== null && spentCents !== null ? capCents - spentCents : null;
  const isOver = leftCents !== null && leftCents < 0;
  const atLimit = spentStatus === "limit";
  // P1-05: totals count up instead of jumping (mount renders exact; motion
  // plays only on changes). Null-safe: the hooks always run, "—" bypasses them.
  const rolledSpent = useRollingNumber(spentCents ?? 0);
  const rolledCap = useRollingNumber(capCents ?? 0);
  const rolledLeft = useRollingNumber(leftCents === null ? 0 : Math.abs(leftCents));
  const rolledProjected = useRollingNumber(projectedCents ?? 0);
  const rolledAllowance = useRollingNumber(dailyAllowanceCents ?? 0);
  // P1-02: shared <Money> (auto precision in summaries); sr-only exact text
  // keeps getByText-style assertions working via `.sr-only` selectors.
  const overMoney =
    isOver && leftCents !== null ? (
      <Money cents={rolledLeft} currency={currency} precision="auto" srCents={-leftCents} />
    ) : null;

  if (isCollapsed) {
    return (
      <section
        aria-label="Month budget summary"
        data-testid="kpi-card"
        className="flex items-center justify-between gap-3 rounded-card border border-hairline bg-card px-4 py-2.5 shadow-sm transition-all"
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-body">
          <span className="text-label uppercase text-text-secondary">Spent:</span>
          <span
            className={cn("font-bold tabular currency-sensitive", KPI_STATUS_CLASS[spentStatus])}
            data-status={spentCents === null ? undefined : spentStatus}
          >
            {spentCents === null ? "—" : <Money cents={rolledSpent} currency={currency} precision="auto" srCents={spentCents} />}
          </span>
          {capCents !== null && (
            <span className="text-label text-text-secondary">
              / <Money cents={rolledCap} currency={currency} precision="auto" srCents={capCents} />
            </span>
          )}
          {usedPercent !== null && leftCents !== null && (
            isOver ? (
              <button
                type="button"
                data-testid="kpi-chip"
                onClick={() => {
                  haptics.tap();
                  openOverspend(yearMonth);
                }}
                className={cn(
                  "rounded-full px-3 py-0.5 -my-3 min-h-11 text-[11px] font-semibold tabular currency-sensitive",
                  "bg-[var(--tint-coral-bg)] text-coral transition-transform active:scale-95",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                )}
              >
                {overMoney} over
              </button>
            ) : (
              <span
                data-testid="kpi-chip"
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-semibold tabular currency-sensitive",
                  atLimit ? "bg-[var(--tint-coral-bg)] text-coral" : "bg-hairline text-text-secondary"
                )}
              >
                {atLimit ? "At limit" : <><Money cents={rolledLeft} currency={currency} precision="auto" srCents={leftCents!} /> left</>}
              </span>
            )
          )}
        </div>
        <button type="button" aria-label={capCents === null ? `Set ${new Date(`${yearMonth}-01T12:00:00`).toLocaleString("en-US", { month: "long" })} budget` : "Manage month budget"} data-testid="kpi-budget-edit" onClick={() => openOverspend(yearMonth)} className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full px-2 text-accent">
          {capCents === null ? <span className="text-label font-semibold">Set budget</span> : <Pencil size={16} strokeWidth={1.5} aria-hidden="true" />}
        </button>
        <button
          type="button"
          data-testid="kpi-collapse-toggle"
          onClick={() => setCollapsed(false)}
          aria-label="Expand KPI card"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-text-secondary hover:bg-hairline hover:text-text-primary transition-colors"
        >
          <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </section>
    );
  }

  return (
    <section
      aria-label="Month budget summary"
      data-testid="kpi-card"
      className="rounded-hero border border-hairline bg-card p-card-padding"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-label uppercase text-text-secondary">Spent</span>
        <span
          className={cn("text-currency tabular currency-sensitive", KPI_STATUS_CLASS[spentStatus])}
          data-status={spentCents === null ? undefined : spentStatus}
        >
          {spentCents === null ? "—" : <Money cents={rolledSpent} currency={currency} precision="auto" srCents={spentCents} />}
        </span>
      </div>

      {/* Usage bar — flat tint fill; budget-health scale only (§3.1).
          P2-05: mounts from 0 (scaleX); over-budget shows an overshoot nub
          past the full track with truthful aria (track stays ≤100%). */}
      <div className="relative mt-stack-gap h-2 rounded-full bg-hairline">
        {usedPercent !== null && usedTruePercent !== null && (
          <>
            <div
              role="progressbar"
              aria-label="Monthly budget used"
              aria-valuenow={usedTruePercent}
              aria-valuemin={0}
              aria-valuemax={Math.max(100, usedTruePercent)}
              data-testid="kpi-progress"
              data-overflow={usedTruePercent > 100 ? "true" : "false"}
              className={cn(
                "chart-fill-x h-full overflow-hidden rounded-full transition-[width]",
                  spentStatus === "over" || atLimit
                  ? "bg-coral/70"
                  : spentStatus === "warn"
                    ? "bg-amber/80"
                    : "bg-mint/90"
              )}
              style={{ width: `${usedPercent}%` }}
            />
            {usedTruePercent > 100 && (
              <span
                aria-hidden="true"
                data-testid="kpi-progress-overflow"
                className="absolute top-1/2 -right-0.5 h-3 w-1.5 -translate-y-1/2 rounded-full bg-coral/70"
              />
            )}
          </>
        )}
      </div>

      <dl className="mt-stack-gap grid grid-cols-2 gap-stack-gap">
        <div>
          <dt className="text-label uppercase text-text-secondary">
            {isOver ? "Over by" : atLimit ? "At limit" : "Remaining"}
          </dt>
          <dd
            className={cn(
              "mt-1 text-title tabular currency-sensitive",
              KPI_STATUS_CLASS[spentStatus]
            )}
          >
            {leftCents === null ? "—" : <Money cents={rolledLeft} currency={currency} precision="auto" srCents={Math.abs(leftCents)} />}
          </dd>
        </div>
        <div className="text-right">
          <dt className="text-label uppercase text-text-secondary">
            Projected EOM
          </dt>
          <dd
            className={cn(
              "mt-1 text-title tabular currency-sensitive",
              KPI_STATUS_CLASS[projectedStatus]
            )}
            data-projected-status={projectedCents === null ? undefined : projectedStatus}
          >
            {projectedCents === null
              ? "—"
              : <Money cents={rolledProjected} currency={currency} precision="auto" srCents={projectedCents} />}
          </dd>
        </div>
      </dl>

      {dailyAllowanceCents !== null && (
        <div
          data-testid="kpi-daily-allowance"
          className="mt-stack-gap flex items-center justify-between rounded-xl bg-hairline/60 px-3 py-2 text-[12px]"
        >
          <span className="text-text-secondary">
            {isOver
              ? `Over budget (${remainingDays}d left)`
              : `Daily Allowance (${remainingDays}d left)`}
          </span>
          <span
            className={cn(
              "font-semibold tabular currency-sensitive",
              isOver ? "text-coral" : "text-text-primary"
            )}
          >
            {overMoney !== null ? (
              <>{overMoney} over</>
            ) : (
              dailyAllowanceCents !== null && <><Money cents={rolledAllowance} currency={currency} precision="auto" srCents={dailyAllowanceCents} />/day</>
            )}
          </span>
        </div>
      )}

      {/* Bottom row (RC6-07a): caption LEFT, collapse toggle RIGHT as a
          44pt thumb target — one-hand access. Mirrors the collapsed
          banner, whose toggle already sits on the right. */}
      <div className="mt-stack-gap flex items-center justify-between gap-2">
        <p className="text-left text-label text-text-secondary">
          {usedPercent === null
            ? "No monthly budget set"
            : isOver
              ? <>{overMoney} over budget</>
              : atLimit ? "At limit" : `${usedPercent}% of budget used`}
        </p>
        <button type="button" aria-label={capCents === null ? `Set ${new Date(`${yearMonth}-01T12:00:00`).toLocaleString("en-US", { month: "long" })} budget` : "Manage month budget"} data-testid="kpi-budget-edit" onClick={() => openOverspend(yearMonth)} className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full px-2 text-accent">
          {capCents === null ? <span className="text-label font-semibold">Set budget</span> : <Pencil size={16} strokeWidth={1.5} aria-hidden="true" />}
        </button>
        <button
          type="button"
          data-testid="kpi-collapse-toggle"
          onClick={() => setCollapsed(true)}
          aria-label="Collapse KPI card"
          className="flex h-10 w-11 shrink-0 items-center justify-center rounded-full text-text-secondary hover:bg-hairline hover:text-text-primary transition-colors"
        >
          <ChevronUp size={18} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
