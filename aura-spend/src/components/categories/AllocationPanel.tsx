"use client";

import { useMemo, useState } from "react";
import { Minus, Plus, Split } from "lucide-react";
import { cn } from "@/lib/cn";
import type { SupportedCurrency } from "@/utils/money";
import { Money } from "@/components/common/Money";
import { allocateBudget } from "@/utils/mathAllocation";
import type { Cents, CategoryTreeItem } from "@/types/models";
import { allocationBalance, childTargetTotal } from "@/utils/budgetPlanning";

interface AllocationPanelProps {
  /** The parent's own monthly cap being distributed (integer cents). */
  parentCapCents: Cents;
  /** Direct sub-categories receiving shares, in display order. */
  childNodes: readonly CategoryTreeItem[];
  currency: SupportedCurrency;
  /** Receives the exact per-child allocation in stable child order. */
  onApply: (allocations: Cents[]) => Promise<void>;
}

/**
 * Hare-Niemeyer distribution UI (S04-T06 · PRD FR-CAT-06 · TECH §8.2 · I03).
 *
 * Integer weight steppers per child feed the REAL allocator — no parallel
 * math here — so the preview provably sums to the parent cap every render.
 * The guarantee line states the invariant outright; zero-weight children are
 * excluded from shares (and marked as such) while any single positive weight
 * keeps the split well-defined. A lone child passes straight through.
 */
export function AllocationPanel({
  parentCapCents,
  childNodes,
  currency,
  onApply,
}: AllocationPanelProps) {
  const initialWeights = useMemo(
    () =>
      childNodes.map(
        (child) => Math.max(1, Math.round((child.monthlyBudgetCapCents ?? 0) / 1000))
      ),
    [childNodes]
  );
  const [weights, setWeights] = useState<number[]>(initialWeights);
  const [applying, setApplying] = useState(false);
  const [appliedNote, setAppliedNote] = useState<string | null>(null);

  const hasPositiveWeight = weights.some((w) => w > 0);

  const allocations: Cents[] = useMemo(() => {
    if (!hasPositiveWeight) return childNodes.map(() => 0);
    return allocateBudget(parentCapCents, weights);
  }, [parentCapCents, weights, childNodes, hasPositiveWeight]);

  const previewSum = allocations.reduce((sum, a) => sum + a, 0);
  const effectiveTargets = allocations.map((amount, i) => amount > 0 ? amount : childTargetTotal(childNodes[i]!));
  const effectiveTotal = effectiveTargets.reduce((sum, amount) => sum + amount, 0);
  const inheritedOverage = allocationBalance(parentCapCents, effectiveTotal).overAllocatedCents;

  function step(index: number, delta: number): void {
    setWeights((prev) =>
      prev.map((w, i) => (i === index ? Math.max(0, w + delta) : w))
    );
    setAppliedNote(null);
  }

  async function apply(): Promise<void> {
    setApplying(true);
    try {
      await onApply(allocations);
      setAppliedNote(inheritedOverage > 0 ? "Targets applied. Inherited child targets leave this parent over-allocated; logging stays available." : "Targets applied to all sub-categories.");
    } catch (cause) {
      setAppliedNote(cause instanceof Error ? cause.message : "Could not apply caps. Please retry.");
    } finally {
      setApplying(false);
    }
  }

  return (
    <section
      aria-label="Distribute cap across sub-categories"
      data-testid="allocation-panel"
      className="flex flex-col gap-2 rounded-card border border-hairline bg-card p-card-padding"
    >
      <h4 className="flex items-center gap-2 text-label uppercase text-text-secondary">
        <Split size={14} strokeWidth={1.5} />
        Distribute <Money cents={parentCapCents} currency={currency} precision="auto" /> across{" "}
        {childNodes.length} sub-categories
      </h4>
      <p className="text-label text-text-secondary">These are slices inside the parent target, not extra budget. Applying replaces child targets; the parent target and month budget stay unchanged.</p>

      <ul className="flex flex-col">
        {childNodes.map((child, i) => {
          const excluded = weights[i] === 0;
          return (
            <li
              key={child.id}
              data-testid={`allocation-row-${child.name}`}
              className={cn(
                "flex min-h-11 items-center justify-between gap-2 border-b border-hairline py-1 last:border-b-0",
                excluded && "opacity-60"
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate text-body text-text-primary">
                  {child.name}
                </span>
                {excluded && (
                  <span className="rounded-full bg-hairline px-2 py-0.5 text-label uppercase text-text-secondary">
                    Excluded
                  </span>
                )}
              </span>
              <span className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  aria-label={`Decrease weight of ${child.name}`}
                  onClick={() => step(i, -1)}
                  disabled={excluded}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-text-secondary disabled:opacity-30"
                >
                  <Minus size={14} strokeWidth={1.5} />
                </button>
                <span
                  data-testid={`weight-${child.name}`}
                  aria-live="polite"
                  className="w-8 text-center text-body tabular text-text-primary"
                >
                  {weights[i]}
                </span>
                <button
                  type="button"
                  aria-label={`Increase weight of ${child.name}`}
                  onClick={() => step(i, +1)}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-text-secondary"
                >
                  <Plus size={14} strokeWidth={1.5} />
                </button>
                <span
                  data-testid={`preview-${child.name}`}
                  data-expected-cents={allocations[i]}
                  className="ml-1 w-20 text-right text-body font-medium tabular text-text-primary"
                >
                  <Money cents={effectiveTargets[i] ?? 0} currency={currency} precision="auto" />
                  {excluded && child.children.length > 0 && <span className="block text-label text-text-secondary">Inherited; own target cleared</span>}
                </span>
              </span>
            </li>
          );
        })}
      </ul>

      {/* THE exact-sum guarantee line (PRD FR-CAT-06) */}
      <div
        data-testid="guarantee-line"
        className="flex flex-col gap-1 text-label normal-case text-text-secondary"
      >
        {hasPositiveWeight ? (
          <>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center rounded-full bg-[var(--tint-mint-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--tint-mint-fg)]">
                ✓ Own-target shares allocated
              </span>
              <span className="text-body font-medium text-text-primary">
                <Money cents={parentCapCents} currency={currency} precision="auto" /> matched
              </span>
            </div>
            <div>
              Splits exactly:{" "}
              <strong className="tabular text-text-primary">
                {parentCapCents.toLocaleString("en-US")}¢
              </strong>{" "}
              — preview sum{" "}
              <span className="tabular">{previewSum.toLocaleString("en-US")}¢</span>{" "}
              (zero drift)
            </div>
          </>
        ) : (
          <p>Give at least one sub-category a weight above zero to split.</p>
        )}
      </div>

      {hasPositiveWeight && <p data-testid="effective-allocation" className={inheritedOverage > 0 ? "text-label text-amber" : "text-label text-text-secondary"}>
        Effective child targets: <Money cents={effectiveTotal} currency={currency} precision="auto" />.
        {inheritedOverage > 0 && <> Over-allocated by <Money cents={inheritedOverage} currency={currency} precision="auto" /> because clearing an own target preserves its capped descendants. Logging stays available.</>}
      </p>}

      <button
        type="button"
        data-testid="apply-allocation"
        onClick={() => void apply()}
        disabled={!hasPositiveWeight || applying}
        className="min-h-11 rounded-xl bg-accent px-4 py-2 text-body font-semibold text-on-accent disabled:opacity-50"
      >
        Apply caps to sub-categories
      </button>
      {appliedNote && (
        <p role="status" className="text-body text-[var(--tint-mint-fg)]">
          {appliedNote}
        </p>
      )}
    </section>
  );
}
