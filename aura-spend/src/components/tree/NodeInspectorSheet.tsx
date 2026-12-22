"use client";

import { Drawer } from "vaul";
import { Archive, Pencil, Trash2 } from "lucide-react";
import { BudgetBar } from "@/components/categories/BudgetBar";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import { useRepository } from "@/components/providers/StorageProvider";
import { NoticeHost } from "@/components/providers/NoticeHost";
import type { SupportedCurrency } from "@/utils/money";
import { Money } from "@/components/common/Money";
import { budgetProgress } from "@/utils/budgetProgress";
import type { CategoryTreeItem } from "@/types/models";
import { CategoryTargetDetails } from "@/components/categories/CategoryTargetDetails";

interface NodeInspectorSheetProps {
  item: CategoryTreeItem;
  currency: SupportedCurrency;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  readOnly?: boolean;
}

/**
 * Screen-8 Liquid Glass inspector (S04-T05): breadcrumbs, badge, live
 * Spent/Cap rollups — the SAME hydrated values as manager bars and graph
 * nodes because all three render from one T01 forest. Read-only surface;
 * mutations delegate to the edit drawer / guided delete flow.
 */
export function NodeInspectorSheet({
  item,
  currency,
  onClose,
  onEdit,
  onDelete,
  readOnly = false,
}: NodeInspectorSheetProps) {
  const getRepository = useRepository();
  const progress = budgetProgress(
    item.totalMonthlySpentCents,
    item.totalBudgetCapCents
  );
  const segments = item.path.split(" > ");

  return (
    <Drawer.Root open onOpenChange={(next) => !next && onClose()}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-[var(--scrim)]" />
        <Drawer.Content
          data-testid="node-inspector"
          className="glass-material specular-top fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[60dvh] w-full max-w-md flex-col rounded-t-[28px]"
          style={{ transform: "translateZ(0)", contain: "paint" }}
        >
          <div className="flex justify-center pt-3">
            <div
              className="h-1.5 w-12 rounded-full bg-hairline"
              aria-hidden="true"
            />
          </div>

          <NoticeHost
            scope="overlay"
            className="shrink-0 px-container-margin pt-2"
          />

          <div className="flex items-center gap-1 px-container-margin pt-2 text-label uppercase text-text-secondary">
            {segments.map((seg, i) => (
              <span key={`${seg}-${i}`} className="flex items-center gap-1">
                {i > 0 && <span aria-hidden="true">›</span>}
                <span>{seg}</span>
              </span>
            ))}
          </div>

          <Drawer.Title className="sr-only">{item.name} details</Drawer.Title>
          <Drawer.Description className="sr-only">
            Spending and budget rollup for {item.path}
          </Drawer.Description>

          <div className="flex flex-col gap-stack-gap overflow-y-auto px-container-margin py-stack-gap">
            <div className="flex items-center gap-4 pt-1">
              <CategoryIconBadge
                icon={item.icon}
                colorHex={item.colorHex}
                size={56}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-title text-text-primary">
                  {item.name}
                </p>
                <p data-testid="inspector-rollup" className="text-body text-text-secondary">
                  <span className="text-currency tabular text-text-primary">
                    <Money cents={item.totalMonthlySpentCents} currency={currency} precision="auto" />
                  </span>
                  {item.totalBudgetCapCents > 0 && (
                    <> / <Money cents={item.totalBudgetCapCents} currency={currency} precision="auto" /></>
                  )}
                  {" · "}
                  {progress.band !== null && progress.percent !== null
                    ? `${progress.percent}% of cap`
                    : "no cap set"}
                  {(progress.band === "over" || progress.band === "limit") && (
                    <span className="ml-2 rounded-full bg-[var(--tint-coral-bg)] px-2 py-0.5 text-label uppercase text-[var(--tint-coral-fg)]">
                      {progress.band === "over" ? "Over category target" : "At limit"}
                    </span>
                  )}
                </p>
              </div>
            </div>

            <BudgetBar
              spentCents={item.totalMonthlySpentCents}
              capCents={item.totalBudgetCapCents}
              label={`tree-${item.name}`}
            />

            <CategoryTargetDetails node={item} currency={currency} />
            {item.children.length > 0 && (
              <ul className="rounded-card border border-hairline bg-card p-card-padding text-body">
                {item.children.map((child) => (
                  <li
                    key={child.id}
                    data-testid={`inspector-child-${child.name}`}
                    className="flex min-h-11 items-center justify-between border-b border-hairline py-2 last:border-b-0"
                  >
                    <span className="truncate text-text-primary">
                      {child.name}
                    </span>
                    <span className="tabular text-text-secondary">
                      <Money cents={child.totalMonthlySpentCents} currency={currency} precision="auto" />
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {readOnly ? (
              <p className="pb-2 text-center text-body text-text-secondary">
                System category. It cannot be edited or deleted.
              </p>
            ) : (
              <div className="flex flex-col gap-2 pb-2">
                <button
                  type="button"
                  onClick={onEdit}
                  data-testid="inspector-edit"
                  className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2 text-body font-semibold text-on-accent"
                >
                  <Pencil size={16} strokeWidth={1.5} /> Edit details
                </button>
                <button
                  type="button"
                  data-testid="inspector-archive"
                  onClick={() => {
                    void (async () => {
                      const repo = await getRepository();
                      await repo.updateCategoryNode(item.id, {
                        isArchived: !item.isArchived,
                      });
                      onClose();
                    })();
                  }}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-hairline bg-card px-4 py-2 text-body font-medium text-text-primary"
                >
                  <Archive size={16} strokeWidth={1.5} />
                  {item.isArchived ? "Restore from archive" : "Archive"}
                </button>
                <button
                  type="button"
                  onClick={onDelete}
                  data-testid="inspector-delete"
                  className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--tint-coral-bg)] px-4 py-2 text-body font-semibold text-[var(--tint-coral-fg)]"
                >
                  <Trash2 size={16} strokeWidth={1.5} /> Delete…
                </button>
              </div>
            )}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
