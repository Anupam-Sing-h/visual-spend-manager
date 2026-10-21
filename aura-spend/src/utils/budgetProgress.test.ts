import { describe, expect, it } from "vitest";
import { budgetProgress, fillPercent } from "./budgetProgress";

/**
 * S04-T02 — boundary table locking the documented band rules:
 * over >100% · at limit =100% · near ≥75% · under <75%.
 */
describe("budgetProgress", () => {
  it.each([
    // [spent, cap, expected band, expected percent]
    [0, 50_000, "under", 0], // zero spend
    [25_000, 50_000, "under", 50], // partial
    [37_499, 50_000, "under", 75], // just below the amber boundary
    [37_500, 50_000, "near", 75], // exact 75% enters Near
    [50_000, 50_000, "limit", 100],
    [50_001, 50_000, "over", 100], // rounded 100% still has a real one-cent overage
    [65_001, 50_000, "over", 130], // over budget
    [1, 3, "under", 33], // rounding down
    [2, 3, "under", 67], // 66.67 rounds to 67% but band is decided by RATIO (<0.75)
  ] as const)("%s/%s → %s (%s%)", (spent, cap, band, percent) => {
    expect(budgetProgress(spent, cap)).toEqual({
      band,
      ratio: spent / cap,
      percent,
    });
  });

  it("no budget context: cap 0 yields null band/ratio/percent", () => {
    expect(budgetProgress(12_345, 0)).toEqual({
      band: null,
      ratio: null,
      percent: null,
    });
  });

  it("guards the integer-cents contract (I01)", () => {
    expect(() => budgetProgress(10.5, 100)).toThrowError(RangeError);
    expect(() => budgetProgress(10, 99.99)).toThrowError(RangeError);
  });

  it("fillPercent clamps the physical track while truth stays in percent", () => {
    expect(fillPercent({ band: "over", ratio: 1.3, percent: 130 })).toBe(100);
    expect(fillPercent({ band: "under", ratio: 0.5, percent: 50 })).toBe(50);
    expect(fillPercent({ band: null, ratio: null, percent: null })).toBe(0);
  });
});
