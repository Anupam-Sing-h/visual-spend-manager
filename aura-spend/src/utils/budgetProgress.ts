import type { Cents } from "@/types/models";

/**
 * Budget-bar band math (S04-T02 · UI_DESIGN_SPEC §3.1 scale · invariant I01).
 *
 * THE canonical spend-vs-cap classifier for every progress surface of the
 * taxonomy screens (manager cards, tree badges, inspector sheet):
 *   ratio >  1.00          → "over"   (coral)
 *   ratio =  1.00          → "limit"  (coral, not over)
 *   ratio ≥  0.75          → "near"   (amber)
 *   otherwise              → "under"  (mint)
 *   cap ≤ 0 / unset        → null     ("no budget context" — never a fake 0%)
 *
 * ADR-001: exactly at the target is at limit, never an overage.
 *
 * The single float division happens at DISPLAY time only; storage inputs are
 * integer-cents-guarded (I01).
 */

export type BudgetBand = "under" | "near" | "limit" | "over";

export interface BudgetProgress {
  /** null ⇒ no budget context (cap unset or zero). */
  band: BudgetBand | null;
  /** spent ÷ cap; null without budget context. */
  ratio: number | null;
  /** Integer display percent (may exceed 100 when over). */
  percent: number | null;
}

const NEAR_THRESHOLD = 0.75;

export function budgetProgress(
  spentCents: Cents,
  capCents: Cents
): BudgetProgress {
  if (!Number.isInteger(spentCents) || !Number.isInteger(capCents)) {
    throw new RangeError("budgetProgress requires integer cents (I01)");
  }
  if (capCents <= 0) {
    return { band: null, ratio: null, percent: null };
  }
  const ratio = spentCents / capCents;
  const percent = Math.round(ratio * 100);
  const band: BudgetBand =
    spentCents > capCents ? "over" : spentCents === capCents ? "limit" : ratio >= NEAR_THRESHOLD ? "near" : "under";
  return { band, ratio, percent };
}

/** Bar-fill percentage clamped to the physical track (0–100). */
export function fillPercent(progress: BudgetProgress): number {
  if (progress.percent === null) return 0;
  return Math.min(100, Math.max(0, progress.percent));
}
