import { describe, expect, it } from "vitest";
import {
  buildHeatBands,
  effectiveDailyCapCents,
  heatBandClass,
  resolveHeatBand,
} from "./heatBands";

/**
 * Boundary-table proof (S03-T03 verification #1): every threshold edge is
 * asserted at exact-cents precision, including the +1¢ flips.
 */
describe("resolveHeatBand — boundary table", () => {
  // Cap $4.00 = 400¢: quarter=100, half=200, full=400.
  const CAP = 400;

  it.each([
    [0, "neutral", "zero spend is calm regardless of cap"],
    [1, "tint-1", "first cent enters tint-1"],
    [100, "tint-1", "exactly-25% stays tint-1 (≤)"],
    [101, "tint-2", "25% + 1¢ flips to tint-2"],
    [200, "tint-2", "exactly-50% stays tint-2"],
    [201, "tint-3", "50% + 1¢ flips to tint-3"],
    [400, "tint-3", "exactly-100% stays tint-3 (at cap, not over)"],
    [401, "over", "100% + 1¢ flips to coral over-budget"],
    [100000, "over", "far over saturates"],
  ])("%i¢ → %s (%s)", (spent, expected) => {
    expect(resolveHeatBand(spent, CAP)).toBe(expected);
  });

  it("odd caps floor the thresholds without off-by-one drift (cap 2419¢)", () => {
    // quarter = 604.75 → 604; half = 1209.5 → 1209
    expect(resolveHeatBand(604, 2419)).toBe("tint-1");
    expect(resolveHeatBand(605, 2419)).toBe("tint-2");
    expect(resolveHeatBand(1209, 2419)).toBe("tint-2");
    expect(resolveHeatBand(1210, 2419)).toBe("tint-3");
    expect(resolveHeatBand(2419, 2419)).toBe("tint-3");
    expect(resolveHeatBand(2420, 2419)).toBe("over");
  });

  it("cap-less grids stay neutral at any spend (uncalibrated = calm)", () => {
    expect(resolveHeatBand(0, null)).toBe("neutral");
    expect(resolveHeatBand(500000, null)).toBe("neutral");
    expect(resolveHeatBand(250, 0)).toBe("neutral"); // degenerate zero cap
  });

  it("non-integer cents are refused the band ladder (I01 guard)", () => {
    expect(resolveHeatBand(Number.NaN, CAP)).toBe("neutral");
    expect(resolveHeatBand(10.5, CAP)).toBe("neutral");
  });
});

describe("effectiveDailyCapCents — fallback math", () => {
  it("prefers dailyBurnCapCents when present", () => {
    expect(
      effectiveDailyCapCents(
        { dailyBurnCapCents: 3000, totalBudgetCapCents: 90000 },
        30
      )
    ).toBe(3000);
  });

  it("falls back to floor(monthly ÷ daysInMonth)", () => {
    // $750 across 31 days → 75000/31 = 2419.35… → 2419¢
    expect(effectiveDailyCapCents({ totalBudgetCapCents: 75000 }, 31)).toBe(2419);
    // exact division keeps every cent
    expect(effectiveDailyCapCents({ totalBudgetCapCents: 90000 }, 30)).toBe(3000);
    // leap February
    expect(effectiveDailyCapCents({ totalBudgetCapCents: 29000 }, 29)).toBe(1000);
  });

  it("no budget / invalid inputs → null (permanently neutral grid)", () => {
    expect(effectiveDailyCapCents(null, 30)).toBeNull();
    expect(effectiveDailyCapCents(undefined, 30)).toBeNull();
    expect(effectiveDailyCapCents({}, 30)).toBeNull();
    expect(effectiveDailyCapCents({ totalBudgetCapCents: 0 }, 30)).toBeNull();
    expect(effectiveDailyCapCents({ dailyBurnCapCents: 0 }, 30)).toBeNull();
    expect(effectiveDailyCapCents({ dailyBurnCapCents: -5 }, 30)).toBeNull();
    expect(effectiveDailyCapCents({ totalBudgetCapCents: 90000 }, 0)).toBeNull();
    expect(effectiveDailyCapCents({ totalBudgetCapCents: 90000 }, 12.5)).toBeNull();
  });
});

describe("buildHeatBands — whole-month memo payload", () => {
  it("maps only present days and preserves exact bands", () => {
    const bands = buildHeatBands(
      { "2026-08-01": 0, "2026-08-02": 50, "2026-08-03": 150, "2026-08-04": 350, "2026-08-05": 999 },
      400
    );
    expect(bands).toEqual({
      "2026-08-01": "neutral",
      "2026-08-02": "tint-1",
      "2026-08-03": "tint-2",
      "2026-08-04": "tint-3",
      "2026-08-05": "over",
    });
  });

  it("empty summary yields an empty map (no phantom cells)", () => {
    expect(buildHeatBands({}, 400)).toEqual({});
  });
});

describe("heatBandClass — CSS token mapping", () => {
  it("each band resolves to its flat-token class", () => {
    expect(heatBandClass(0, 400)).toBe("heat-neutral");
    expect(heatBandClass(50, 400)).toBe("heat-band-1");
    expect(heatBandClass(150, 400)).toBe("heat-band-2");
    expect(heatBandClass(350, 400)).toBe("heat-band-3");
    expect(heatBandClass(500, 400)).toBe("heat-over");
    expect(heatBandClass(500, null)).toBe("heat-neutral");
  });
});
