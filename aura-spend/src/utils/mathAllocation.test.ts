import { describe, expect, it } from "vitest";
import { allocateBudget } from "@/utils/mathAllocation";

describe("allocateBudget — canonical behavior (TECH §8.2)", () => {
  it("splits 100000c three ways as {33334, 33333, 33333}", () => {
    expect(allocateBudget(100000, [1, 1, 1])).toEqual([33334, 33333, 33333]);
  });

  it("single child receives the whole parent", () => {
    expect(allocateBudget(999999999, [42])).toEqual([999999999]);
    expect(allocateBudget(1, [7])).toEqual([1]);
  });

  it("zero parent yields all-zero allocation (shortfall-0 path)", () => {
    expect(allocateBudget(0, [3, 0, 9])).toEqual([0, 0, 0]);
  });

  it("exact division distributes no extra cents", () => {
    expect(allocateBudget(100, [1, 1])).toEqual([50, 50]);
    expect(allocateBudget(300, [2, 1])).toEqual([200, 100]);
  });

  it("ties on remainder hand the extra cent to the LOWER orderIndex", () => {
    // equal weights ⇒ equal remainders ⇒ index 0 wins every tie
    const result = allocateBudget(101, [1, 1, 1]);
    expect(result).toEqual([34, 34, 33]);

    const again = allocateBudget(101, [1, 1, 1]);
    expect(again).toEqual(result); // determinism
  });

  it("handles zero and duplicate weights without dropping exactness", () => {
    const out = allocateBudget(1000, [0, 5, 5, 0, 10]);
    expect(out.reduce((a, b) => a + b, 0)).toBe(1000);
    expect(out[0]).toBe(0);
    expect(out[3]).toBe(0);
    expect(out[2]).toBe(out[1]); // duplicate weights get identical shares
  });

  it("survives maximum-scale budgets exactly", () => {
    const out = allocateBudget(999999999, [13, 7, 29, 2, 2, 41, 6]);
    expect(out.reduce((a, b) => a + b, 0)).toBe(999999999);
  });
});

describe("allocateBudget — rejection paths", () => {
  it.each([
    [[], "at least one child weight"],
    [[0], /weight sum is 0/],
    [[0, 0, 0], /weight sum is 0/],
  ])("weight sum 0 via %j rejected", (weights, message) => {
    expect(() => allocateBudget(500, weights)).toThrowError(message);
  });

  it.each([
    [-1, [1]],
    [1.5, [1]],
  ])("parentCents %j rejected", (cents, weights) => {
    expect(() => allocateBudget(cents, [...weights])).toThrowError(/I01|negative|integer/);
  });

  it.each([-3, 2.75])("negative/fractional weight %j rejected", (weight) => {
    expect(() => allocateBudget(500, [1, weight])).toThrowError();
  });
});

describe("allocateBudget — property suite (1k randomized, I23)", () => {
  it("Σ out ≡ parent ALWAYS across randomized budgets & weight vectors", () => {
    const random = mulberry32(0xbeef02);

    for (let iteration = 0; iteration < 1000; iteration++) {
      const parentCents = 1 + Math.floor(random() * 1_000_000_000);
      const nodeCount = 1 + Math.floor(random() * 50);
      const weights: number[] = [];
      for (let i = 0; i < nodeCount; i++) {
        // mix zeros and duplicates into the corpus
        const roll = random();
        if (roll < 0.15) weights.push(0);
        else if (roll < 0.35) weights.push(weights.length ? weights[weights.length - 1]! : 1);
        else weights.push(1 + Math.floor(random() * 100));
      }
      if (!weights.some((w) => w > 0)) weights[0] = 1;

      const out = allocateBudget(parentCents, weights);

      let sum = 0;
      for (const share of out) {
        sum += share;
        expect(share).toBeGreaterThanOrEqual(0);
      }
      expect(sum).toBe(parentCents);

      // monotonicity: heavier weight never loses; equal weights differ by ≤1c
      for (let i = 0; i < nodeCount; i++) {
        for (let j = i + 1; j < nodeCount; j++) {
          if (weights[i]! > weights[j]!) {
            expect(out[i]!).toBeGreaterThanOrEqual(out[j]!);
          } else if (weights[i]! < weights[j]!) {
            expect(out[j]!).toBeGreaterThanOrEqual(out[i]!);
          } else {
            expect(Math.abs(out[i]! - out[j]!)).toBeLessThanOrEqual(1);
          }
        }
      }

      // determinism probe on every 25th case
      if (iteration % 25 === 0) {
        expect(allocateBudget(parentCents, weights)).toEqual(out);
      }
    }
  }, 60000);
});

function mulberry32(seed: number): () => number {
  let s = seed;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
