"use client";

import { useMemo, useState } from "react";
import { Drawer } from "vaul";
import { CornerUpRight } from "lucide-react";
import { useRepository } from "@/components/providers/StorageProvider";
import { NoticeHost } from "@/components/providers/NoticeHost";
import type { CategoryTreeItem, UUID } from "@/types/models";
import { parentOptionsFor } from "@/utils/parentOptions";

interface MoveCategorySheetProps {
  item: CategoryTreeItem;
  /** Full flat forest — option legality + sibling counting. */
  flatNodes: readonly CategoryTreeItem[];
  onClose: () => void;
}

const ROOT_SENTINEL = "__root__";

/**
 * Explicit move mode (S04-T07 · PRD FR-CAT-02): pick a new branch and a
 * position among its siblings — no drag library, mobile-appropriate. The
 * option list comes from `parentOptionsFor`, which excludes the mover and
 * its whole descendant set, so the repository's typed cycle guard can never
 * fire from this UI (defense-in-depth mirror). Same-parent picks are pure
 * reorders; both scopes come back densely reindexed by the repository.
 */
export function MoveCategorySheet({
  item,
  flatNodes,
  onClose,
}: MoveCategorySheetProps) {
  const getRepository = useRepository();

  const options = useMemo(
    () => parentOptionsFor(flatNodes, item.id),
    [flatNodes, item.id]
  );

  const currentParentKey = item.parentId ?? ROOT_SENTINEL;
  const [parentRaw, setParentRaw] = useState<string>(currentParentKey);
  const chosenParentId: UUID | null =
    parentRaw === ROOT_SENTINEL ? null : parentRaw;

  // siblings in the TARGET scope excluding the mover itself
  const targetSiblings = useMemo(
    () =>
      flatNodes.filter(
        (n) => n.parentId === chosenParentId && n.id !== item.id
      ),
    [flatNodes, chosenParentId, item.id]
  );

  const [position, setPosition] = useState(() =>
    Math.min(
      chosenParentId === item.parentId ? item.orderIndex : targetSiblings.length,
      targetSiblings.length
    )
  );

  const clampedPosition = Math.max(0, Math.min(position, targetSiblings.length));
  const isReorder = chosenParentId === item.parentId;

  async function confirm(): Promise<void> {
    const repo = await getRepository();
    await repo.reparentCategoryNode(item.id, chosenParentId, clampedPosition);
    onClose();
  }

  return (
    <Drawer.Root open onOpenChange={(next) => !next && onClose()}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-[var(--scrim)]" />
        <Drawer.Content
          data-testid="move-sheet"
          className="glass-material specular-top fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[70dvh] w-full max-w-md flex-col rounded-t-[28px]"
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
              Move “{item.name}”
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
            <section aria-label="Destination">
              <h4 className="mb-2 text-label uppercase text-text-secondary">
                New branch
              </h4>
              <select
                aria-label="New branch"
                data-testid="move-target"
                value={parentRaw}
                onChange={(e) => setParentRaw(e.target.value)}
                className="h-11 w-full rounded-xl border border-hairline bg-card px-3 text-body text-text-primary"
              >
                {options.map((opt) => (
                  <option
                    key={opt.id ?? ROOT_SENTINEL}
                    value={opt.id ?? ROOT_SENTINEL}
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 px-1 text-label normal-case text-text-secondary">
                Illegal destinations (the category itself and its own
                sub-categories) never appear here — mirroring the storage
                engine&apos;s cycle guard.
              </p>
            </section>

            <section aria-label="Position">
              <h4 className="mb-2 text-label uppercase text-text-secondary">
                {isReorder ? "Reorder within current branch" : "Position"}
              </h4>
              <div className="flex min-h-11 items-center justify-between rounded-card border border-hairline bg-card px-card-padding py-2">
                <button
                  type="button"
                  aria-label="Move earlier"
                  data-testid="position-down"
                  disabled={clampedPosition === 0}
                  onClick={() => setPosition((p) => p - 1)}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-text-secondary disabled:opacity-30"
                >
                  −
                </button>
                <span className="text-body tabular text-text-primary" aria-live="polite">
                  Position {clampedPosition + 1} of {targetSiblings.length + 1}
                </span>
                <button
                  type="button"
                  aria-label="Move later"
                  data-testid="position-up"
                  disabled={clampedPosition >= targetSiblings.length}
                  onClick={() => setPosition((p) => p + 1)}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-text-secondary disabled:opacity-30"
                >
                  +
                </button>
              </div>
              {targetSiblings.length > 0 && (
                <ol className="mt-2 flex flex-col gap-1 px-1 text-label text-text-secondary">
                  {Array.from({ length: targetSiblings.length + 1 }, (_, slot) => {
                    const before = targetSiblings[slot - 1]?.name;
                    const after = targetSiblings[slot]?.name;
                    return (
                      <li key={slot} className={slot === clampedPosition ? "text-accent" : undefined}>
                        {before ? `after ${before}` : "at the top"}
                        {after && before ? `, before ${after}` : after ? `, before ${after}` : ", at the end"}
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>

            <button
              type="button"
              data-testid="confirm-move"
              onClick={() => void confirm()}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2 text-body font-semibold text-on-accent"
            >
              <CornerUpRight size={16} strokeWidth={1.5} />
              {isReorder
                ? `Reorder to position ${clampedPosition + 1}`
                : `Move to ${options.find((o) => (o.id ?? ROOT_SENTINEL) === parentRaw)?.label}`}
            </button>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
