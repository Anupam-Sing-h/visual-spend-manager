import { describe, expect, it } from "vitest";
import {
  daysElapsedFor,
  daysInYearMonth,
  kpiUsageStatus,
  projectEom,
  shiftYearMonth,
} from "./projection";

describe("projectEom — golden math (FR-CAL-05)", () => {
  it("day-1 edge scales one observed day across the whole month", () => {
    expect(projectEom(1000, 1, 31)).toBe(31000);
    expect(projectEom(0, 1, 31)).toBe(0);
  });

  it("last-day edge collapses to the observed spend itself", () => {
    expect(projectEom(123456, 30, 30)).toBe(123456);
    expect(projectEom(123456, 31, 31)).toBe(123456);
  });

  it("past months (elapsed ≥ dim) never extrapolate", () => {
    expect(projectEom(50000, 35, 31)).toBe(50000);
  });

  it("future months with zero elapsed days project zero", () => {
    expect(projectEom(99999, 0, 31)).toBe(0);
  });

  it("mid-month projection rounds the rational exactly", () => {
    // 1000·31/3 = 10333.33… → 10333
    expect(projectEom(1000, 3, 31)).toBe(10333);
    // exact division stays exact: 1500·30/5 = 9000
    expect(projectEom(1500, 5, 30)).toBe(9000);
    // .5 rounds half-up: 505·31/10 = 1565.5 → 1566
    expect(projectEom(505, 10, 31)).toBe(1566);
  });

  it("rejects nonsensical day counts instead of returning garbage", () => {
    expect(() => projectEom(100, 2.5, 31)).toThrow(RangeError);
    expect(() => projectEom(100, 1, 0)).toThrow(RangeError);
  });
});

describe("daysElapsedFor — month-relative observation window", () => {
  const today = "2026-08-14";

  it("current month uses today's day-of-month", () => {
    expect(daysElapsedFor("2026-08", today, 31)).toBe(14);
  });

  it("past months are fully observed", () => {
    expect(daysElapsedFor("2026-07", today, 31)).toBe(31);
    expect(daysElapsedFor("2025-12", today, 31)).toBe(31);
  });

  it("future months observe nothing", () => {
    expect(daysElapsedFor("2026-09", today, 30)).toBe(0);
  });
});

describe("kpiUsageStatus — exact boundary ladder", () => {
  const CAP = 40000; // $400

  it.each([
    [0, "ok"],
    [1, "ok"],
    [29999, "ok"], // 74.9975% — just below warn
    [30000, "warn"], // exactly 75%
    [30001, "warn"],
    [39999, "warn"], // 99.9975%
    [40000, "limit"], // exactly 100% is not over
    [40001, "over"],
    [40000000, "over"],
  ] as const)("%i¢ against $400 cap → %s", (used, expected) => {
    expect(kpiUsageStatus(used, CAP)).toBe(expected);
  });

  it("no cap configured → permanently ok (accent-free)", () => {
    expect(kpiUsageStatus(99000000, null)).toBe("ok");
    expect(kpiUsageStatus(99000000, 0)).toBe("ok");
  });
});

describe("shiftYearMonth + daysInYearMonth", () => {
  it("shifts across year boundaries in both directions", () => {
    expect(shiftYearMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftYearMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftYearMonth("2026-08", -7)).toBe("2026-01");
    expect(shiftYearMonth("2026-08", -8)).toBe("2025-12");
    expect(shiftYearMonth("2026-08", 0)).toBe("2026-08");
  });

  it("counts days leap-aware from string keys", () => {
    expect(daysInYearMonth("2026-02")).toBe(28);
    expect(daysInYearMonth("2028-02")).toBe(29); // leap year
    expect(daysInYearMonth("2026-01")).toBe(31);
    expect(daysInYearMonth("2026-04")).toBe(30);
  });
});
