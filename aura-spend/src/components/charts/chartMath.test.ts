import { describe, expect, it } from "vitest";
import {
  arcPath,
  clamp01,
  polarToCartesian,
  tickLine,
} from "./chartMath";

/**
 * S05-T03 golden geometry — hand-computed endpoints (3-decimal tolerance).
 * Screen space: y down, 0° = +x, clockwise sweeps.
 */

const CX = 90;
const CY = 90;
const R = 70;

function pathNumbers(d: string): number[] {
  return [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
}

function expectPathCloseTo(d: string, expected: number[]): void {
  const nums = pathNumbers(d);
  expect(nums).toHaveLength(expected.length);
  nums.forEach((n, i) => expect(n).toBeCloseTo(expected[i]!, 3));
}

describe("polarToCartesian (S05-T03)", () => {
  it("maps the four quadrants exactly", () => {
    expect(polarToCartesian(0, 0, 1, 0)).toEqual({ x: 1, y: 0 });
    const down = polarToCartesian(CX, CY, R, 90);
    expect(down.x).toBeCloseTo(90, 9);
    expect(down.y).toBeCloseTo(160, 9);
    const up = polarToCartesian(CX, CY, R, 270);
    expect(up.x).toBeCloseTo(90, 9);
    expect(up.y).toBeCloseTo(20, 9);
    const left = polarToCartesian(CX, CY, R, 180);
    expect(left.x).toBeCloseTo(20, 9);
    expect(left.y).toBeCloseTo(90, 9);
  });
});

describe("arcPath (S05-T03)", () => {
  it("empty path for non-positive sweep", () => {
    expect(arcPath(CX, CY, R, 135, 135)).toBe("");
    expect(arcPath(CX, CY, R, 135, 100)).toBe("");
  });

  it("quarter arc: largeArc=0, exact endpoints", () => {
    const d = arcPath(CX, CY, R, 135, 180);
    // 135°: (90 − 70·√2/2, 90 + 70·√2/2); 180°: (20, 90)
    expectPathCloseTo(d, [
      40.5025, 139.4975, 70, 70, 0, 0, 1, 20, 90,
    ]);
  });

  it("270° gauge track: largeArc=1, 135° → 45°", () => {
    const d = arcPath(CX, CY, R, 135, 405);
    expectPathCloseTo(d, [
      40.5025, 139.4975, 70, 70, 0, 1, 1, 139.4975, 139.4975,
    ]);
  });

  it("full circle via 360° sweep keeps a valid large arc", () => {
    const d = arcPath(0, 0, 10, 0, 360);
    expect(d.startsWith("M 10 0")).toBe(true);
    expect(d).toContain("A 10 10 0 1 1");
    const [x, y] = d.split(" ").slice(-2).map(Number);
    expect(x).toBeCloseTo(10, 6);
    expect(y).toBeCloseTo(0, 6);
  });
});

describe("clamp01 (S05-T03)", () => {
  it("clamps display ratios into [0, 1]", () => {
    expect(clamp01(-0.5)).toBe(0);
    expect(clamp01(0)).toBe(0);
    expect(clamp01(0.75)).toBe(0.75);
    expect(clamp01(1)).toBe(1);
    expect(clamp01(1.5)).toBe(1);
  });
});

describe("tickLine (S05-T03)", () => {
  it("spans inner→outer radius at the given angle", () => {
    const tick = tickLine(CX, CY, 64, 76, 337.5);
    expect(tick.from.x).toBeCloseTo(90 + 64 * Math.cos((337.5 * Math.PI) / 180), 6);
    expect(tick.from.y).toBeCloseTo(90 + 64 * Math.sin((337.5 * Math.PI) / 180), 6);
    expect(tick.to.x).toBeCloseTo(90 + 76 * Math.cos((337.5 * Math.PI) / 180), 6);
    expect(tick.to.y).toBeCloseTo(90 + 76 * Math.sin((337.5 * Math.PI) / 180), 6);
  });
});
