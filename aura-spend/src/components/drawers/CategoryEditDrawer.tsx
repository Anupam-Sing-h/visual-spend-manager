"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Drawer } from "vaul";
import { CurrencyEntryGate } from "@/components/onboarding/CurrencyEntryGate";
import { NoticeHost } from "@/components/providers/NoticeHost";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  CATEGORY_ICON_IDS,
  type CategoryIconId,
  formatIconLabelFromAria,
  iconAriaLabel,
  isCuratedIconId,
  normalizeCategoryIconId,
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
  const [icon, setIcon] = useState<CategoryIconId>(() =>
    normalizeCategoryIconId(editing?.icon)
  );
  const [capInput, setCapInput] = useState(() =>
    editing?.monthlyBudgetCapCents != null && editing.monthlyBudgetCapCents > 0
      ? (editing.monthlyBudgetCapCents / 100).toFixed(2)
      : ""
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const contentRef = useRef<HTMLDivElement | null>(null);
  const [contentEl, setContentEl] = useState<HTMLDivElement | null>(null);
  const attachContentRef = useCallback((node: HTMLDivElement | null) => {
    contentRef.current = node;
    setContentEl(node);
  }, []);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const [nameInputEl, setNameInputEl] = useState<HTMLInputElement | null>(null);
  const [openSettled, setOpenSettled] = useState(false);
  const iconButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const userInteractedRef = useRef(false);
  const scrolledInitialIconRef = useRef(false);

  const prefersReducedMotion = useCallback(
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    []
  );

  // Track drawer slide completion independently of CurrencyEntryGate and after
  // Vaul mounts the portal content node so the settle timer/animationend stay accurate.
  useEffect(() => {
    if (!open || isEdit) {
      setOpenSettled(false);
      if (!open) {
        userInteractedRef.current = false;
        scrolledInitialIconRef.current = false;
      }
      return;
    }

    if (openSettled || contentEl === null) return;

    const animations =
      typeof contentEl.getAnimations === "function"
        ? contentEl.getAnimations()
        : [];
    const animationsFinished =
      animations.length > 0 &&
      animations.every((a) => a.playState === "finished");

    if (prefersReducedMotion() || animationsFinished) {
      setOpenSettled(true);
      return;
    }

    const onAnimationEnd = (event: AnimationEvent) => {
      if (event.target !== contentEl) return;
      if (event.animationName && event.animationName !== "slideFromBottom") {
        return;
      }
      setOpenSettled(true);
    };

    contentEl.addEventListener("animationend", onAnimationEnd);
    const fallbackTimer = window.setTimeout(() => {
      setOpenSettled(true);
    }, 520);

    return () => {
      contentEl.removeEventListener("animationend", onAnimationEnd);
      window.clearTimeout(fallbackTimer);
    };
  }, [open, isEdit, openSettled, contentEl, prefersReducedMotion]);

  // Issue #27: decouple opening the Vaul sheet from summoning the mobile keyboard.
  // Once both the slide settles and the name field mounts (including after
  // CurrencyEntryGate confirms), move focus onto #cat-name unless the user has
  // already interacted with another control.
  useEffect(() => {
    if (!open || isEdit || !openSettled || nameInputEl === null) return;

    let cancelled = false;
    const contentEl = contentRef.current;
    const rafId = window.requestAnimationFrame(() => {
      if (cancelled || !nameInputEl.isConnected || userInteractedRef.current) {
        return;
      }
      const active = document.activeElement;
      if (
        active instanceof HTMLElement &&
        active !== document.body &&
        active !== contentEl &&
        active !== headingRef.current &&
        active !== cancelBtnRef.current &&
        active !== nameInputEl &&
        contentEl?.contains(active)
      ) {
        return;
      }
      nameInputEl.focus();
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [open, isEdit, openSettled, nameInputEl]);

  // Edit mode may start on an icon scrolled past column 5; reveal it without
  // taking focus away from the heading.
  useEffect(() => {
    if (!open || !isEdit || nameInputEl === null || scrolledInitialIconRef.current) {
      return;
    }
    scrolledInitialIconRef.current = true;
    const selectedBtn = iconButtonRefs.current.get(icon);
    selectedBtn?.scrollIntoView?.({
      inline: "nearest",
      block: "nearest",
      behavior: "auto",
    });
  }, [open, isEdit, icon, nameInputEl]);

  const selectedIconLabel = useMemo(
    () => formatIconLabelFromAria(iconAriaLabel(icon)),
    [icon]
  );

  const handleIconKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    const len = CATEGORY_ICON_IDS.length;
    const row = index % 2;
    let nextIndex: number | null = null;

    switch (event.key) {
      case "ArrowRight":
        nextIndex = index + 2 < len ? index + 2 : row;
        break;
      case "ArrowLeft": {
        if (index - 2 >= 0) {
          nextIndex = index - 2;
        } else {
          const last = len - 1;
          nextIndex = last % 2 === row ? last : last - 1;
        }
        break;
      }
      case "ArrowDown":
        nextIndex =
          row === 0 && index + 1 < len
            ? index + 1
            : row === 1
              ? index - 1
              : index;
        break;
      case "ArrowUp":
        nextIndex =
          row === 1 ? index - 1 : index + 1 < len ? index + 1 : index;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = len - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    const nextId = CATEGORY_ICON_IDS[nextIndex]!;
    setIcon(nextId);
    const targetBtn = iconButtonRefs.current.get(nextId);
    targetBtn?.focus({ preventScroll: true });
    targetBtn?.scrollIntoView?.({
      inline: "nearest",
      block: "nearest",
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  };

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
          ref={attachContentRef}
          tabIndex={-1}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            const target = headingRef.current ?? contentRef.current;
            target?.focus({ preventScroll: true });
          }}
          onEscapeKeyDown={(event) => {
            if (event.target instanceof HTMLElement && event.target.closest("[data-escape-contained]")) {
              event.preventDefault();
            }
          }}
          data-testid="category-edit-drawer"
          className="glass-material specular-top fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-[28px] focus:outline-none"
          style={{ transform: "translateZ(0)", contain: "paint" }}
        >
          {/* drag handle */}
          <div className="flex justify-center pt-2.5">
            <div className="h-1 w-9 rounded-full bg-hairline" aria-hidden="true" />
          </div>

          <NoticeHost
            scope="overlay"
            className="shrink-0 px-container-margin pt-2"
          />

          <Drawer.Title
            ref={headingRef}
            tabIndex={-1}
            className="sr-only focus:outline-none"
          >
            {isEdit ? "Edit Category" : "New Category"}
          </Drawer.Title>
          <CurrencyEntryGate>
          <div
            className="contents"
            onPointerDownCapture={() => {
              userInteractedRef.current = true;
            }}
            onKeyDownCapture={() => {
              userInteractedRef.current = true;
            }}
          >
          {/* header */}
          <div className="flex items-center justify-between border-b border-hairline px-container-margin py-2">
            <button
              ref={cancelBtnRef}
              type="button"
              onClick={onClose}
              className="min-h-11 px-1 text-body font-medium text-accent"
            >
              Cancel
            </button>
            <h2
              aria-hidden="true"
              className="text-title text-text-primary"
            >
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

          <div className="flex flex-col gap-3 overflow-y-auto px-container-margin py-3">
            {/* live preview */}
            <div className="flex justify-center">
              <CategoryIconBadge
                icon={icon}
                colorHex={colorHex}
                size={48}
              />
            </div>

            {/* details group */}
            <section aria-label="Category details" className="flex flex-col gap-2">
              <div>
                <label htmlFor="cat-name" className="mb-1 ml-1 block text-label uppercase text-text-secondary font-semibold">
                  Category Name
                </label>
                <input
                  ref={setNameInputEl}
                  id="cat-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Groceries, Dining, Rent"
                  data-testid="drawer-name"
                  aria-invalid={duplicateName || undefined}
                  className="h-11 w-full rounded-card border border-hairline bg-card px-4 text-left text-body text-text-primary placeholder:text-text-secondary/50 focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </div>

              <div>
                <span id="branch-label" className="mb-1 ml-1 block text-label uppercase text-text-secondary font-semibold">
                  Parent Branch
                </span>
                {isEdit ? (
                  <div
                    data-testid="branch-current"
                    className="flex h-11 w-full items-center rounded-card border border-hairline bg-card px-4 text-body text-text-primary"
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
                    className="h-11 w-full rounded-card border border-hairline bg-card px-3 text-left text-body text-text-primary focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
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
              <h3 className="mb-1.5 ml-1 text-label uppercase text-text-secondary">
                Accent Color
              </h3>
              <div
                role="radiogroup"
                aria-label="Accent color"
                data-testid="palette-group"
                className="grid grid-cols-4 gap-2 rounded-card border border-hairline bg-card p-2 min-[360px]:grid-cols-6"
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

            {/* icon grid — compact 2-row horizontal scroll with visible label (#27) */}
            <section aria-label="Icon">
              <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
                <h3 className="text-label uppercase text-text-secondary">
                  Icon
                </h3>
                <span
                  data-testid="selected-icon-label"
                  aria-live="polite"
                  className="rounded-full border border-hairline bg-card px-2.5 py-0.5 text-[12px] font-medium text-text-primary"
                >
                  {selectedIconLabel}
                </span>
              </div>
              <div
                role="radiogroup"
                aria-label="Icon"
                data-testid="icon-grid"
                className="grid grid-flow-col grid-rows-2 auto-cols-max gap-2 overflow-x-auto overscroll-x-contain scroll-px-2 rounded-card border border-hairline bg-card p-2"
              >
                {CATEGORY_ICON_IDS.map((id, index) => {
                  const Icon = resolveCategoryIcon(id);
                  const selected = id === icon;
                  const rovingFocus =
                    selected || (index === 0 && !isCuratedIconId(icon));
                  return (
                    <button
                      key={id}
                      ref={(el) => {
                        if (el) iconButtonRefs.current.set(id, el);
                        else iconButtonRefs.current.delete(id);
                      }}
                      type="button"
                      role="radio"
                      tabIndex={rovingFocus ? 0 : -1}
                      aria-checked={selected}
                      aria-label={iconAriaLabel(id)}
                      onClick={() => setIcon(id)}
                      onKeyDown={(event) => handleIconKeyDown(event, index)}
                      data-testid={`icon-${id}`}
                      className={cn(
                        "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border transition-colors",
                        selected
                          ? "border-accent bg-accent/10 text-accent"
                          : "border-hairline text-text-primary"
                      )}
                    >
                      <Icon size={20} strokeWidth={1.5} />
                    </button>
                  );
                })}
              </div>
            </section>

            {/* budget cap */}
            <section aria-label="Monthly budget allocation">
              <h3 className="mb-1.5 ml-1 text-label uppercase text-text-secondary">
                Recurring category target
              </h3>
              <div className="flex flex-col gap-1.5 rounded-card border border-hairline bg-card p-3">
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
          </div>
          </CurrencyEntryGate>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
