import { Money } from "@/components/common/Money";
import { allocationBalance, childTargetTotal, hasOverAllocation, hasOverTargetDescendant } from "@/utils/budgetPlanning";
import type { CategoryTreeItem } from "@/types/models";
import type { SupportedCurrency } from "@/utils/money";

export function CategoryTargetDetails({ node, currency }: { node: CategoryTreeItem; currency: SupportedCurrency }) {
  const balance = allocationBalance(node.monthlyBudgetCapCents ?? 0, childTargetTotal(node));
  return (
    <div className="text-label text-text-secondary">
      {hasOverTargetDescendant(node) && <p className="text-coral">A sub-category is over its target.</p>}
      {node.children.some(hasOverAllocation) && <p className="text-amber">A sub-category has over-allocated child targets.</p>}
      {balance.overAllocatedCents > 0 && <p className="text-amber">Child targets are over-allocated by <Money cents={balance.overAllocatedCents} currency={currency} precision="auto" />. Logging stays available.</p>}
      {node.children.length > 0 && balance.unallocatedCents > 0 && <p><Money cents={balance.unallocatedCents} currency={currency} precision="auto" /> unallocated within this target.</p>}
    </div>
  );
}
