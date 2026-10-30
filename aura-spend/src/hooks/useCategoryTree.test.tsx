import { act, renderHook, waitFor } from "@testing-library/react";
import { useEffect, useRef } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabaseForTests } from "@/services/storage/DexieDatabase";
import { DexieRepository } from "@/services/storage/DexieRepository";
import type { CategoryForest } from "./useCategoryTree";
import { useCategoryForest, useCategoryTree } from "./useCategoryTree";

/**
 * S04-T01 reactive integration: a write to a LEAF must bump EVERY ancestor's
 * rollup through the live seam without any remount — the property that lets
 * manager bars and tree badges stay honest while the user keeps scrolling.
 */

let repo: DexieRepository;

beforeEach(async () => {
  await resetDatabaseForTests();
  repo = new DexieRepository();
});

async function seedTwoTier(): Promise<{ foodId: string; cafesId: string }> {
  const food = await repo.addCategoryNode({
    name: "Food & Dining",
    icon: "utensils",
    colorHex: "#FF9500",
    parentId: null,
    orderIndex: 0,
    monthlyBudgetCapCents: 100_000,
  });
  const cafes = await repo.addCategoryNode({
    name: "Cafes & Coffee",
    icon: "coffee",
    colorHex: "#30B0C7",
    parentId: food.id,
    orderIndex: 0,
    monthlyBudgetCapCents: 5_000,
  });
  return { foodId: food.id, cafesId: cafes.id };
}

/** Renders the forest while counting renders and flagging any unmount. */
function useProbedForest(
  month: string,
  telemetry: { renders: number; unmounted: boolean }
): CategoryForest | undefined {
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      telemetry.unmounted = true;
    };
    // telemetry is an intentional mutable sink owned by the test — its
    // identity never changes, so listing it as a dep is meaningless noise.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  telemetry.renders += 1;
  return useCategoryForest(month);
}

describe("useCategoryTree / useCategoryForest (S04-T01)", () => {
  it("hydrates through the live seam and reports grand totals", async () => {
    const { foodId, cafesId } = await seedTwoTier();
    const month = "2026-08";

    const hook = renderHook(() => useCategoryForest(month));
    await waitFor(() => expect(hook.result.current).toBeDefined());
    await waitFor(() => expect(hook.result.current!.roots).toHaveLength(1));

    void foodId;
    await act(async () => {
      await repo.addTransaction({
        amountCents: 6_500,
        type: "expense",
        date: "2026-08-14",
        categoryId: cafesId,
        isRecurring: false,
      });
    });

    await waitFor(() =>
      expect(hook.result.current!.grandSpentCents).toBe(6_500)
    );
    expect(hook.result.current!.grandBudgetCapCents).toBe(100_000);
    expect(hook.result.current!.byId.size).toBe(2);
  });

  it("a leaf write bumps every ancestor rollup WITHOUT remount", async () => {
    const { cafesId } = await seedTwoTier();
    const month = "2026-08";

    const telemetry = { renders: 0, unmounted: false };
    const hook = renderHook(() => useProbedForest(month, telemetry));
    await waitFor(() => expect(hook.result.current?.flat.length).toBe(2));
    const rendersAtRest = telemetry.renders;
    expect(telemetry.unmounted).toBe(false);

    await act(async () => {
      await repo.addTransaction({
        amountCents: 1_234,
        type: "expense",
        date: "2026-08-09",
        categoryId: cafesId,
        isRecurring: false,
      });
    });

    await waitFor(() => {
      const forest = hook.result.current;
      expect(forest).toBeDefined();
      const cafes = forest!.byId.get(cafesId);
      const food = forest!.roots[0];
      expect(cafes?.totalMonthlySpentCents).toBe(1_234);
      expect(food?.totalMonthlySpentCents).toBe(1_234);
    });
    // child AND parent both moved — bottom-up in one pass (TECH §8.3)
    expect(hook.result.current!.byId.get(cafesId)!.totalMonthlySpentCents).toBe(1_234);

    expect(telemetry.unmounted).toBe(false);
    expect(telemetry.renders).toBeGreaterThanOrEqual(rendersAtRest);
  });

  it("memoized derivations keep identity between unrelated re-renders", async () => {
    await seedTwoTier();
    const hook = renderHook(() => useCategoryForest("2026-08"));
    await waitFor(() => expect(hook.result.current).toBeDefined());

    const first = hook.result.current!;
    hook.rerender();
    const second = hook.result.current!;

    // same tree snapshot → identical derived structures (no rebuild)
    expect(second).toBe(first);
  });

  it("useCategoryTree returns the raw hydrated array for simple consumers", async () => {
    await seedTwoTier();
    const hook = renderHook(() => useCategoryTree("2026-08"));
    await waitFor(() => expect(hook.result.current).toHaveLength(1));
    expect(hook.result.current![0]!.children[0]!.name).toBe("Cafes & Coffee");
  });
});
