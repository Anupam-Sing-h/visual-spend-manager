/**
 * Display rounding for summary surfaces (owner call): whole major units
 * only (₹1,375 — never ₹1,375.20). Presentation-only; exact cents stay in
 * the math and in `sr-only`, so honesty and screen readers are untouched.
 *
 * Lives here (not `utils/money.ts`): that file is 100%-branch-gated, and
 * this helper must stay importable by both List and Tree without crossing
 * chunk boundaries.
 */
export function displayCents(cents: number): number {
  return Math.round(cents / 100) * 100;
}
