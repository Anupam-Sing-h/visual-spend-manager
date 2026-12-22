"use client";

import { useMemo, useState } from "react";
import { Drawer } from "vaul";
import { AlertTriangle, ArrowRightLeft, FolderInput } from "lucide-react";
import { cn } from "@/lib/cn";
import { useRepository } from "@/components/providers/StorageProvider";
import { NoticeHost } from "@/components/providers/NoticeHost";
import { useLiveCategoryReferenceCount } from "@/services/storage/live";
import type { CategoryTreeItem, UUID } from "@/types/models";
import { collectSubtreeIds } from "@/utils/categoryTree";
import { parentOptionsFor } from "@/utils/parentOptions";

interface DeleteGuardSheetProps {
  node: CategoryTreeItem;
  /** Full flat forest — picker sources + descendant exclusion. */
  flatNodes: readonly CategoryTreeItem[];
  onClose: () => void;
  /** Fired after a successful permanent delete (parent resets selection). */
  onDeleted: () => void;
}

type Step = "summary" | "reassign" | "move-children" | "confirm";

/** Select sentinel distinguishing "chose Top level" from "chose nothing". */
const ROOT_SENTINEL = "__root__";

/**
 * Guided delete flow (S04-T04 · PRD FR-CAT-04 carry-over): surfaces BOTH
 * blocker classes SEPARATELY — referencing transactions (incl. tombstones,
 * matching the repository guard) and active child categories — then walks
 * the user through bulk-reassignment and/or child-resolution before an
 * explicit, undo-less confirmation (FR-X-04 hard-op exception).
 *
 * "Archive whole subtree instead" is offered as the non-destructive escape
 * hatch whenever any blocker exists.
 */
export function DeleteGuardSheet({
  node,
  flatNodes,
  onClose,
  onDeleted,
}: DeleteGuardSheetProps) {
  const getRepository = useRepository();
  const referenceCount = useLiveCategoryReferenceCount(node.id);
  const [step, setStep] = useState<Step>("summary");
  const [reassignTargetId, setReassignTargetId] = useState<UUID | null>(null);
  const [childrenTargetRaw, setChildrenTargetRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const transactionCount = referenceCount ?? 0;
  const childCount = node.children.length;
  const blocked = transactionCount > 0 || childCount > 0;

  const descendantIds = useMemo(() => collectSubtreeIds(node), [node]);

  const reassignCandidates = useMemo(
    () =>
      flatNodes.filter(
        (n) => n.id !== node.id && !descendantIds.has(n.id)
      ),
    [flatNodes, node.id, descendantIds]
  );

  const childrenParentOptions = useMemo(
    () =>
      // options computed over the FULL node set so the mover's own subtree
      // (the deleted branch) is excluded by the cycle-mirroring util
      parentOptionsFor(
        flatNodes.map((item) => item),
        node.id
      ),
    [flatNodes, node.id]
  );

  async function run(fn: () => Promise<void>): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed");
    } finally {
      setBusy(false);
    }
  }

  const reassign = (targetId: UUID) =>
    run(async () => {
      const repo = await getRepository();
      await repo.reassignCategoryTransactions(node.id, targetId);
      setStep("summary"); // live count refresh proves the resolution
    });

  const moveChildren = (targetParentId: UUID | null) =>
    run(async () => {
      const repo = await getRepository();
      let index = 0;
      for (const child of node.children) {
        await repo.reparentCategoryNode(child.id, targetParentId, index++);
      }
      setStep("summary");
    });

  const archiveSubtreeInstead = () =>
    run(async () => {
      const repo = await getRepository();
      await repo.updateCategoryNode(node.id, { isArchived: true });
      for (const id of descendantIds) {
        await repo.updateCategoryNode(id, { isArchived: true });
      }
      onClose();
    });

  const permanentDelete = () =>
    run(async () => {
      const repo = await getRepository();
      await repo.deleteCategoryNode(node.id);
      onDeleted();
    });

  return (
    <Drawer.Root open onOpenChange={(next) => !next && onClose()}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-[var(--scrim)]" />
        <Drawer.Content
          data-testid="delete-guard-sheet"
          className="glass-material specular-top fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-[28px]"
          style={{ transform: "translateZ(0)", contain: "paint" }}
        >
          <div className="flex justify-center pt-3">
            <div className="h-1.5 w-12 rounded-full bg-hairline" aria-hidden="true" />
          </div>
          <NoticeHost
            scope="overlay"
            className="shrink-0 px-container-margin pt-2"
          />
          <div className="flex items-center justify-between border-b border-hairline px-container-margin py-3">
            <Drawer.Title className="text-title text-text-primary">
              Delete “{node.name}”
            </Drawer.Title>
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 px-2 text-body font-medium text-accent"
            >
              Cancel
            </button>
          </div>

          <div className="flex flex-col gap-stack-gap overflow-y-auto px-container-margin py-section-margin">
            {step === "summary" && (
              <>
                <p className="text-body text-text-secondary">
                  Resolve everything attached to this category before it can
                  be removed.
                </p>
                <BlockerRow
                  testId="blocker-transactions"
                  icon={<ArrowRightLeft size={18} strokeWidth={1.5} />}
                  count={transactionCount}
                  one="transaction references this category"
                  many="transactions reference this category"
                  actionLabel={
                    transactionCount > 0 ? "Reassign transactions…" : undefined
                  }
                  onAction={() => setStep("reassign")}
                />
                <BlockerRow
                  testId="blocker-children"
                  icon={<FolderInput size={18} strokeWidth={1.5} />}
                  count={childCount}
                  one="active sub-category lives below it"
                  many="active sub-categories live below it"
                  actionLabel={childCount > 0 ? "Move sub-categories…" : undefined}
                  onAction={() => setStep("move-children")}
                />

                {blocked && (
                  <button
                    type="button"
                    onClick={archiveSubtreeInstead}
                    disabled={busy}
                    data-testid="archive-instead"
                    className="min-h-11 rounded-xl border border-hairline bg-card px-4 py-2 text-body font-medium text-text-primary"
                  >
                    Archive “{node.name}” and its contents instead
                  </button>
                )}

                {!blocked && (
                  <button
                    type="button"
                    onClick={() => setStep("confirm")}
                    data-testid="to-confirm"
                    className="min-h-11 rounded-xl bg-[var(--tint-coral-bg)] px-4 py-2 text-body font-semibold text-[var(--tint-coral-fg)]"
                  >
                    Continue to deletion…
                  </button>
                )}
              </>
            )}

            {step === "reassign" && (
              <>
                <p className="text-body text-text-secondary">
                  Move every transaction (including deleted history) onto
                  another category, then return here.
                </p>
                <select
                  aria-label="Reassignment target"
                  data-testid="reassign-target"
                  value={reassignTargetId ?? ""}
                  onChange={(e) => setReassignTargetId(e.target.value || null)}
                  className="h-11 rounded-xl border border-hairline bg-card px-3 text-body text-text-primary"
                >
                  <option value="" disabled>
                    Choose a category…
                  </option>
                  {reassignCandidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.path}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!reassignTargetId || busy}
                  data-testid="do-reassign"
                  onClick={() =>
                    reassignTargetId !== null && reassign(reassignTargetId)
                  }
                  className="min-h-11 rounded-xl bg-accent px-4 py-2 text-body font-semibold text-on-accent disabled:opacity-50"
                >
                  {`Move ${transactionCount} transaction${
                    transactionCount === 1 ? "" : "s"
                  }`}
                </button>
              </>
            )}

            {step === "move-children" && (
              <>
                <p className="text-body text-text-secondary">
                  Choose where the {childCount} active sub-categories should
                  live. They keep their own history and budgets.
                </p>
                <select
                  aria-label="New parent for sub-categories"
                  data-testid="children-target"
                  value={childrenTargetRaw}
                  onChange={(e) => setChildrenTargetRaw(e.target.value)}
                  className="h-11 rounded-xl border border-hairline bg-card px-3 text-body text-text-primary"
                >
                  <option value="" disabled>
                    Choose a destination…
                  </option>
                  {childrenParentOptions.map((opt) => (
                    <option
                      key={opt.id ?? ROOT_SENTINEL}
                      value={opt.id ?? ROOT_SENTINEL}
                    >
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={childrenTargetRaw === "" || busy}
                  data-testid="do-move-children"
                  onClick={() =>
                    moveChildren(
                      childrenTargetRaw === ROOT_SENTINEL
                        ? null
                        : childrenTargetRaw
                    )
                  }
                  className="min-h-11 rounded-xl bg-accent px-4 py-2 text-body font-semibold text-on-accent disabled:opacity-50"
                >
                  Move {childCount} sub-categories
                </button>
              </>
            )}

            {step === "confirm" && (
              <>
                <p className="flex items-start gap-2 text-body text-[var(--tint-coral-fg)]">
                  <AlertTriangle size={18} strokeWidth={1.5} className="mt-0.5 shrink-0" />
                  “{node.name}” will be removed permanently. This cannot be
                  undone — there is no undo toast for this operation.
                </p>
                <button
                  type="button"
                  onClick={permanentDelete}
                  disabled={busy}
                  data-testid="do-delete"
                  className="min-h-11 rounded-xl bg-[var(--tint-coral-bg)] px-4 py-2 text-body font-semibold text-[var(--tint-coral-fg)]"
                >
                  Delete “{node.name}” permanently
                </button>
              </>
            )}

            {error && (
              <p role="alert" className="text-body text-[var(--tint-coral-fg)]">
                {error}
              </p>
            )}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

function BlockerRow({
  testId,
  icon,
  count,
  one,
  many,
  actionLabel,
  onAction,
}: {
  testId: string;
  icon: React.ReactNode;
  count: number;
  one: string;
  many: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const clear = count === 0;
  return (
    <div
      data-testid={testId}
      data-count={count}
      className={cn(
        "flex items-center gap-3 rounded-card border px-card-padding py-3",
        clear
          ? "border-hairline bg-card opacity-70"
          : "border-hairline bg-card"
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
          clear
            ? "bg-hairline text-text-secondary"
            : "bg-[var(--tint-amber-bg)] text-[var(--tint-amber-fg)]"
        )}
      >
        {icon}
      </span>
      <span className="flex-1 text-body text-text-primary">
        <strong className="tabular">{count}</strong> {count === 1 ? one : many}
      </span>
      {actionLabel && (
        <button
          type="button"
          onClick={onAction}
          className="min-h-11 px-2 text-body font-medium text-accent"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
