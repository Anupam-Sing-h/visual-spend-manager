import type { Cents } from "@/types/models";

/**
 * Hare-Niemeyer largest-remainder allocation (TECH §8.2 · invariants I03/I23).
 *
 * Guarantees `Σ out ≡ parentCents` — zero-penny drift — using exact integer
 * arithmetic internally (BigInt numerators), so even the largest permitted
 * budgets never touch floating-point rounding. Ordering of the leftover
 * cents is identical to ranking fractional remainders descending because
 * every remainder shares the denominator Σw.
 *
 * Steps (§8.2):
 *   1. quota[i]        = P·w[i] / Σw
 *   2. alloc[i]        = floor(quota[i])
 *   3. remainder[i]    = quota[i] − alloc[i]
 *   4. shortfall       = P − Σ alloc
 *   5. sort by remainder desc (tie-break: orderIndex asc) and hand +1 cent
 *      to the first `shortfall` children.
 */
export function allocateBudget(
  parentCents: Cents,
  weights: readonly number[]
): Cents[] {
  assertNonNegativeInteger(parentCents, "parentCents");
  if (!Number.isInteger(weights.length) || weights.length === 0) {
    throw new RangeError("allocateBudget requires at least one child weight");
  }
  for (const weight of weights) {
    assertNonNegativeInteger(weight, "weight");
  }

  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  if (totalWeight === 0) {
    throw new RangeError(
      "weight sum is 0; budgets can only be split across positive weights"
    );
  }

  const parent = BigInt(parentCents);
  const denominator = BigInt(totalWeight);

  let flooredSum = BigInt(0);
  const remainders = weights.map((weight, index) => {
    const numerator = parent * BigInt(weight);
    flooredSum += numerator / denominator;
    return { index, remainder: numerator % denominator };
  });

  const shortfall = Number(parent - flooredSum);

  // deterministic: remainder desc, then original orderIndex asc
  remainders.sort((a, b) =>
    a.remainder === b.remainder
      ? a.index - b.index
      : a.remainder > b.remainder
        ? -1
        : 1
  );

  const allocation = weights.map((_, index) =>
    Number((parent * BigInt(weights[index]!)) / denominator)
  );
  for (let k = 0; k < shortfall; k++) {
    allocation[remainders[k]!.index] += 1;
  }

  return allocation;
}

function assertNonNegativeInteger(value: number, label: string): void {
  if (!Number.isInteger(value)) {
    throw new RangeError(`${label} must be an integer (I01)`);
  }
  if (value < 0) {
    throw new RangeError(`${label} must not be negative`);
  }
}
