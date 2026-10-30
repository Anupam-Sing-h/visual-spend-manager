"use client";

import { useState } from "react";
import { Money } from "@/components/common/Money";
import { useRepository } from "@/components/providers/StorageProvider";
import { useLiveSettings } from "@/services/storage/live";
import { allocationBalance, hasOverAllocation } from "@/utils/budgetPlanning";
import type { CategoryTreeItem, Cents } from "@/types/models";
import type { SupportedCurrency } from "@/utils/money";

export function BudgetPlanSummary({ roots, monthCapCents, currency }: {
  roots: readonly CategoryTreeItem[];
  monthCapCents: Cents;
  currency: SupportedCurrency;
}) {
  const settings = useLiveSettings();
  const getRepository = useRepository();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const assigned = roots.reduce((sum, root) => sum + root.totalBudgetCapCents, 0);
  const balance = allocationBalance(monthCapCents, assigned);
  const showNotice = settings !== undefined && !settings.budgetModelNoticeDismissedAt
    && (balance.overAllocatedCents > 0 || roots.some(hasOverAllocation));

  async function dismissNotice() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const repository = await getRepository();
      await repository.updateSettings({ budgetModelNoticeDismissedAt: new Date().toISOString() });
    } catch {
      setError("Could not dismiss this notice. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-label="Category target allocation" className="flex flex-col gap-2 text-label text-text-secondary">
      <p>Category targets recur every month. Changing months changes spending, not targets.</p>
      {monthCapCents > 0 ? (
        <p data-testid="month-allocation" className={balance.overAllocatedCents > 0 ? "text-amber" : undefined}>
          {balance.overAllocatedCents > 0 ? <>
            Root category targets exceed the month budget by <Money cents={balance.overAllocatedCents} currency={currency} precision="auto" />.
            {" "}Over-allocated plans never block logging.
          </> : balance.unallocatedCents > 0 ? <>
            <Money cents={balance.unallocatedCents} currency={currency} precision="auto" /> unallocated. Assigning it to categories is optional.
          </> : "Root category targets match the month budget."}
        </p>
      ) : <p>No month budget set. Category targets do not create a month budget.</p>}
      {showNotice && (
        <div data-testid="budget-model-notice" className="rounded-card border border-hairline bg-card p-3">
          <p className="font-semibold text-text-primary">Category targets now use parent envelopes</p>
          <p>Children are slices inside a parent target, not extra budget. Saved amounts have not changed. Review over-allocated targets when convenient.</p>
          <button type="button" disabled={saving} onClick={() => void dismissNotice()} className="min-h-11 text-accent disabled:opacity-40">
            {saving ? "Saving…" : "Got it"}
          </button>
          {error && <p role="alert" className="text-coral">{error}</p>}
        </div>
      )}
    </section>
  );
}
