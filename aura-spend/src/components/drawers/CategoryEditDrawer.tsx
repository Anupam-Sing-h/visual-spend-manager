"use client";

import { useMemo, useState } from "react";
import { Drawer } from "vaul";
import { CurrencyEntryGate } from "@/components/onboarding/CurrencyEntryGate";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  CATEGORY_ICON_IDS,
  resolveCategoryIcon,
} from "@/lib/categoryIcons";
import { CATEGORY_PALETTE } from "@/lib/categoryPalette";
import type {
  CategoryNode,
  CategoryTreeItem,
  Cents,
  UUID,
} from "@/types/models";
import { parentOptionsFor } from "@/utils/parentOptions";
import { parseAmountToCents, type SupportedCurrency } from "@/utils/money";
import { useLiveSettings } from "@/services/storage/live";
import { useCurrencyDraftRepository } from "@/hooks/useCurrencyDraftRepository";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import { AllocationPanel } from "@/components/categories/AllocationPanel";
import { CategoryTargetDetails } from "@/components/categories/CategoryTargetDetails";

export interface CategoryEditorTarget {
  /** null ⇒ creating a new node. */
  editingId: UUID | null;
  /** Preselected parent for creates (e.g. "+" inside a parent card). */
  initialParentId: UUID | null;
}

interface CategoryEditDrawerProps {
  open: boolean;
  onClose: () => void;
  target: CategoryEditorTarget;
  /** Full live forest for sibling lookups + parent options (T01 seam). */
  nodes: readonly CategoryTreeItem[];
  /** Flat lookup including subs — derive siblings without re-walking. */
  flatNodes: readonly CategoryTreeItem[];
  /** S04-T04: hands deletion to the guided blocker flow (parent-hosted). */
  onRequestDelete?: (node: CategoryTreeItem) => void;
  /** S04-T07: hands relocation to the move sheet (parent-hosted). */
  onRequestMove?: (node: CategoryTreeItem) => void;
}

/**
 * Screen 9 — Add/Edit Category sheet (S04-T03 · PRD FR-CAT-01).
 * Liquid Glass control-layer container (I18); every taxonomy rule is
 * enforced at this form boundary BEFORE the repository adds its backstops:
 * name required + unique per parent scope (case-insensitive), curated
 * six-hue palette, curated lucide icon grid, cap input parsed through
 * parseAmountToCents so floats are structurally impossible (I01), and
 * parent choices limited to depth-legal targets (FR-CAT-02).
 */
export function CategoryEditDrawer({
  open,
  onClose,
  target,
  nodes,
  flatNodes,
  onRequestDelete,
  onRequestMove,
}: CategoryEditDrawerProps) {
  const settings = useLiveSettings();
  const getRepository = useCurrencyDraftRepository(open, settings, onClose, true);
  const currency: SupportedCurrency = settings?.currencyCode ?? "USD";

  const isEdit = target.editingId !== null;
  const editing = useMemo(
    () => flatNodes.find((n) => n.id === target.editingId) ?? null,
    [flatNodes, target.editingId]
  );

  // ---- form state -------------------------------------------------------
  const [name, setName] = useState(() => editing?.name ?? "");
  const [editingVersion] = useState(() => editing?.version);
  const [parentId, setParentId] = useState<UUID | null>(
    () =>
      editing?.parentId ??
      target.initialParentId ??
      null
  );
  const [colorHex, setColorHex] = useState(
    () => editing?.colorHex ?? CATEGORY_PALETTE[0]!.hex
  );
  const [icon, setIcon] = useState(() => editing?.icon ?? CATEGORY_ICON_IDS[0]!);
  const [capInput, setCapInput] = useState(() =>
    editing?.monthlyBudgetCapCents != null && editing.monthlyBudgetCapCents > 0
      ? (editing.monthlyBudgetCapCents / 100).toFixed(2)
      : ""
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const parsedCap: Cents | null = useMemo(
    () => (capInput.trim() === "" ? null : parseAmountToCents(capInput)),
    [capInput]
  );
  const capInvalid = capInput.trim() !== "" && (parsedCap === null || parsedCap <= 0);

  // ---- sibling uniqueness context --------------------------------------
  const siblingNames = useMemo(() => {
    const scope = parentId;
    return new Set(
      flatNodes
        .filter((n) => n.parentId === scope && n.id !== target.editingId)
        .map((n) => n.name.trim().toLowerCase())
    );
  }, [flatNodes, parentId, target.editingId]);

  const duplicateName =
    name.trim() !== "" && siblingNames.has(name.trim().toLowerCase());

  const parentOptions = useMemo(
    () => (isEdit ? [] : parentOptionsFor(nodes, null)),
    [isEdit, nodes]
  );

  const canSave =
    name.trim().length > 0 && !duplicateName && !capInvalid && !saving;

  /** Fire-and-close helper for lifecycle buttons (archive/restore). */
  const runLifecycle = (fn: () => Promise<unknown>): void => {
    setSaving(true);
    fn()
      .then(() => onClose())
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "Operation failed")
      )
      .finally(() => setSaving(false));
  };

  async function handleSave(): Promise<void> {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    const trimmed = name.trim();
    const capPatch =
      parsedCap === null
        ? { monthlyBudgetCapCents: undefined as Cents | undefined }
        : { monthlyBudgetCapCents: parsedCap };

    try {
      const repo = await getRepository();
      if (isEdit && editing) {
        await repo.updateCategoryNode(editing.id, {
          name: trimmed,
          colorHex,
          icon,
          ...capPatch,
        }, editingVersion);
      } else {
        const siblingsUnderScope = flatNodes.filter(
          (n) => n.parentId === parentId
        ).length;
        const input: Omit<CategoryNode, "id" | "createdAt" | "updatedAt" | "isDeleted" | "syncStatus" | "version"> = {
          name: trimmed,
          icon,
          colorHex,
          parentId,
          orderIndex: siblingsUnderScope,
          isArchived: false,
          ...capPatch,
        };
        await repo.addCategoryNode(input);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save category");
    } finally {
      setSaving(false);
    }
  }

  // Conditional mount AFTER all hooks (Rules of Hooks): closing fully
  // unmounts the form so the next open never inherits stale keystrokes.
  if (!open) return null;

  return (
    <Drawer.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-[var(--scrim)]" />
        <Drawer.Content
          onEscapeKeyDown={(event) => {
            if (event.target instanceof HTMLElement && event.target.closest("[data-escape-contained]")) {
              event.preventDefault();
            }
          }}
          data-testid="category-edit-drawer"
          className="glass-material specular-top fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-[28px]"
          style={{ transform: "translateZ(0)", contain: "paint" }}
        >
          {/* drag handle */}
          <div className="flex justify-center pt-3">
            <div className="h-1.5 w-12 rounded-full bg-hairline" aria-hidden="true" />
          </div>

          <Drawer.Title className="sr-only">{isEdit ? "Edit Category" : "New Category"}</Drawer.Title>
          <CurrencyEntryGate>
          {/* header */}
          <div className="flex items-center justify-between border-b border-hairline px-container-margin py-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 px-1 text-body font-medium text-accent"
            >
              Cancel
            </button>
            <h2 className="text-title text-text-primary">
              {isEdit ? "Edit Category" : "New Category"}
            </h2>
            <button
              type="button"
              onClick={handleSave}
              disabled={!canSave}
              data-testid="drawer-save"
              className="min-h-11 px-1 text-body font-semibold text-accent disabled:opacity-40"
            >
              Save
            </button>
          </div>

          <div className="flex flex-col gap-section-margin overflow-y-auto px-container-margin py-section-margin">
            {/* live preview */}
            <div className="flex justify-center">
              <CategoryIconBadge
                icon={icon}
                colorHex={colorHex}
                size={64}
              />
            </div>

            {/* details group */}
            <section aria-label="Category details" className="flex flex-col gap-3">
              <div>
                <label htmlFor="cat-name" className="mb-1.5 ml-1 block text-label uppercase text-text-secondary font-semibold">
                  Category Name
                </label>
                <input
                  id="cat-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Groceries, Dining, Rent"
                  data-testid="drawer-name"
                  aria-invalid={duplicateName || undefined}
                  autoFocus
                  className="h-12 w-full rounded-card border border-hairline bg-card px-4 text-left text-body text-text-primary placeholder:text-text-secondary/50 focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </div>

              <div>
                <span id="branch-label" className="mb-1.5 ml-1 block text-label uppercase text-text-secondary font-semibold">
                  Parent Branch
                </span>
                {isEdit ? (
                  <div
                    data-testid="branch-current"
                    className="flex h-12 w-full items-center rounded-card border border-hairline bg-card px-4 text-body text-text-primary"
                  >
                    {editing?.path ?? ""}
                  </div>
                ) : (
                  <select
                    aria-labelledby="branch-label"
                    value={parentId ?? ""}
                    onChange={(e) =>
                      setParentId(e.target.value === "" ? null : e.target.value)
                    }
                    data-testid="drawer-parent"
                    className="h-12 w-full rounded-card border border-hairline bg-card px-3 text-left text-body text-text-primary focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                  >
                    {parentOptions.map((opt) => (
                      <option key={opt.id ?? "__root"} value={opt.id ?? ""}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {(duplicateName || error || capInvalid) && (
                <div
                  role="alert"
                  data-testid="drawer-error"
                  className="rounded-card border border-[var(--tint-coral-fg)]/30 bg-[var(--tint-coral-bg)] px-card-padding py-2.5 text-body text-[var(--tint-coral-fg)]"
                >
                  {duplicateName
                    ? "A category with this name already exists in this branch."
                    : capInvalid
                      ? "Enter a positive amount like 12, 12.5 or 12.55 (max 9 digits), or leave empty for no own target."
                      : error}
                </div>
              )}
            </section>

            {/* accent color */}
            <section aria-label="Accent color">
              <h3 className="mb-2 ml-1 text-label uppercase text-text-secondary">
                Accent Color
              </h3>
              <div
                role="radiogroup"
                aria-label="Accent color"
                data-testid="palette-group"
                className="grid grid-cols-4 gap-2 rounded-card border border-hairline bg-card p-3 sm:grid-cols-6"
              >
                {CATEGORY_PALETTE.map((swatch) => {
                  const selected = swatch.hex.toUpperCase() === colorHex.toUpperCase();
                  return (
                    <button
                      key={swatch.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={`Color ${swatch.id}`}
                      onClick={() => setColorHex(swatch.hex)}
                      data-testid={`swatch-${swatch.id}`}
                      className={cn(
                        "relative mx-auto flex h-11 w-11 items-center justify-center rounded-full transition-transform",
                        selected && "scale-110 ring-2 ring-accent ring-offset-2 ring-offset-card"
                      )}
                      style={{ backgroundColor: swatch.hex }}
                    >
                      {selected && (
                        <Check size={14} strokeWidth={2.5} className="text-white drop-shadow-sm" />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* icon grid */}
            <section aria-label="Icon">
              <h3 className="mb-2 ml-1 text-label uppercase text-text-secondary">
                Icon
              </h3>
              <div
                role="radiogroup"
                aria-label="Icon"
                className="grid grid-cols-4 gap-3 rounded-card border border-hairline bg-card p-4 sm:grid-cols-5"
              >
                {CATEGORY_ICON_IDS.map((id) => {
                  const Icon = resolveCategoryIcon(id);
                  const selected = id === icon;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={`Icon ${id}`}
                      onClick={() => setIcon(id)}
                      data-testid={`icon-${id}`}
                      className={cn(
                        "flex aspect-square min-h-11 w-full items-center justify-center rounded-lg border",
                        selected
                          ? "border-accent bg-accent/10 text-accent"
                          : "border-hairline text-text-primary"
                      )}
                    >
                      <Icon size={22} strokeWidth={1.5} />
                    </button>
                  );
                })}
              </div>
            </section>

            {/* budget cap */}
            <section aria-label="Monthly budget allocation">
              <h3 className="mb-2 ml-1 text-label uppercase text-text-secondary">
                Recurring category target
              </h3>
              <div className="flex flex-col gap-2 rounded-card border border-hairline bg-card p-card-padding">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="cat-cap" className="text-body font-medium text-text-primary">
                    Monthly target
                  </label>
                  <div className="flex items-center gap-1 rounded-xl border border-hairline bg-canvas px-3 py-1.5 focus-within:border-accent">
                    <span className="text-sm font-semibold text-text-secondary">
                      {currency === "USD" ? "$" : currency === "EUR" ? "€" : currency === "GBP" ? "£" : "₹"}
                    </span>
                    <input
                      id="cat-cap"
                      inputMode="decimal"
                      value={capInput}
                      onChange={(e) => setCapInput(e.target.value)}
                      placeholder="0.00"
                      data-testid="drawer-cap"
                      aria-invalid={capInvalid || undefined}
                      className="h-11 w-24 border-none bg-transparent text-right text-body font-semibold tabular text-text-primary focus:outline-none"
                    />
                  </div>
                </div>
                <p className="text-xs text-text-secondary">
                  {parsedCap !== null
                    ? `Stored exactly as ${parsedCap.toLocaleString("en-US")}¢`
                    : "Leave empty for no own target; capped children still roll up."}
                </p>
                <p className="text-xs text-text-secondary">This recurring target covers the whole subtree. Child targets are slices inside it. It never blocks logging or changes the month budget.</p>
                {editing && !capInvalid && <CategoryTargetDetails node={{ ...editing, monthlyBudgetCapCents: parsedCap ?? undefined }} currency={currency} />}
              </div>
            </section>

            {/* S04-T06 — Hare-Niemeyer distribution for parent caps */}
            {isEdit && editing && editing.children.length > 0 && parsedCap !== null && parsedCap > 0 && parsedCap !== editing.monthlyBudgetCapCents && <p className="text-label text-text-secondary">Save target changes before distributing to children.</p>}
            {isEdit && editing && editing.children.length > 0 && parsedCap !== null && parsedCap > 0 && parsedCap === editing.monthlyBudgetCapCents && (
              <AllocationPanel
                key={parsedCap}
                parentCapCents={parsedCap}
                childNodes={editing.children}
                currency={currency}
                onApply={async (allocations) => {
                  const repo = await getRepository();
                  for (let i = 0; i < editing.children.length; i++) {
                    await repo.updateCategoryNode(editing.children[i]!.id, {
                      monthlyBudgetCapCents: (allocations[i] ?? 0) > 0 ? allocations[i] : undefined,
                    });
                  }
                }}
              />
            )}

            {/* lifecycle / danger zone (S04-T04/T07) */}
            {isEdit && editing && (
              <section aria-label="Lifecycle" className="flex flex-col gap-2">
                <button
                  type="button"
                  data-testid="archive-toggle"
                  disabled={saving}
                  onClick={() =>
                    runLifecycle(async () => {
                      const repo = await getRepository();
                      await repo.updateCategoryNode(editing.id, {
                        isArchived: !editing.isArchived,
                      });
                    })
                  }
                  className="min-h-11 rounded-xl border border-hairline bg-card px-4 py-2 text-body font-medium text-text-primary"
                >
                  {editing.isArchived
                    ? "Restore from archive"
                    : "Archive category (hides from pickers, keeps history)"}
                </button>
                <button
                  type="button"
                  data-testid="request-move"
                  onClick={() => {
                    onClose();
                    onRequestMove?.(editing);
                  }}
                  className="min-h-11 rounded-xl border border-hairline bg-card px-4 py-2 text-body font-medium text-text-primary"
                >
                  Move to another branch / reorder…
                </button>
                <button
                  type="button"
                  data-testid="request-delete"
                  onClick={() => onRequestDelete?.(editing)}
                  className="min-h-11 rounded-xl bg-[var(--tint-coral-bg)] px-4 py-2 text-body font-semibold text-[var(--tint-coral-fg)]"
                >
                  Delete sub-category…
                </button>
              </section>
            )}

            <p className="pb-2 text-center text-label text-text-secondary">
              Live preview updates with your color and icon choice.
            </p>
          </div>
          </CurrencyEntryGate>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
