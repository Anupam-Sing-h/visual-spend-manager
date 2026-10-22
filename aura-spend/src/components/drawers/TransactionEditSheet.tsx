"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { SheetShell } from "./SheetShell";
import { CurrencyEntryGate } from "@/components/onboarding/CurrencyEntryGate";
import { NumpadKeypad } from "./NumpadKeypad";
import { CategoryBrowser } from "./CategoryBrowser";
import { SmartLeafChips } from "./SmartLeafChips";
import {
  TransactionDateChip,
  TransactionDetailsFields,
  type DetailsState,
  type RecurrenceChoice,
} from "./TransactionDetailsFields";
import { GlassButton } from "@/components/common/GlassButton";
import { useCurrencyDraftRepository } from "@/hooks/useCurrencyDraftRepository";
import {
  useLiveCategories,
  useLiveCategoryTree,
  useLiveLeafShortcuts,
  useLiveSettings,
  useLiveTransactionById,
} from "@/services/storage/live";
import { deleteWithUndo } from "@/lib/deleteWithUndo";
import { useHapticFeedback } from "@/hooks/useHapticFeedback";
import { toast } from "sonner";
import { parseAmountToCents } from "@/utils/money";
import type { Transaction } from "@/types/models";
import { savedOverspendNotice } from "@/lib/overspendNotice";
import type { IExpenseRepository } from "@/services/storage/IExpenseRepository";
import { useAppStore, type ActiveDrawer } from "@/stores/useAppStore";
import { cn } from "@/lib/cn";

interface EditProposal {
  transactionId: string;
  amountCents: number;
  date: string;
  categoryId: string | null;
  originalCategoryId: string;
  note?: string;
  tags?: string[];
  isRecurring: boolean;
  recurringFrequency?: Exclude<RecurrenceChoice, "none">;
  hydratedVersion: number | undefined;
  original: Transaction;
}

function toDisplay(cents: number): string {
  const whole = Math.floor(cents / 100).toString();
  const frac = (cents % 100).toString().padStart(2, "0");
  return frac === "00" ? whole : `${whole}.${frac}`;
}

function currencySymbol(currencyCode: "USD" | "EUR" | "GBP" | "INR"): string {
  const parts = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currencyCode,
  }).formatToParts(0);
  return parts.find((part) => part.type === "currency")?.value ?? "$";
}

const RECURRENCE_LABELS: Record<RecurrenceChoice, string> = {
  none: "",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
};

/**
 * Edit / delete sheet (PRD FR-LOG-05 · FR-X-04 · stitch screen 5 fields).
 *
 * Reuses the T10 details fields verbatim. Save merges ONLY the edited
 * dimensions — untouched base fields (id/createdAt/receipt link) survive
 * the round-trip via full-record revalidation. Delete is a two-tap confirm
 * (never one-tap destructive, DEVOPS §9) followed by the 5 s undo toast;
 * the sheet closes on either outcome and live queries repaint instantly.
 */
export function TransactionEditSheet() {
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const open = activeDrawer?.name === "edit-transaction";
  const transactionId =
    open && activeDrawer.name === "edit-transaction"
      ? activeDrawer.transactionId
      : null;
  // Ledger-only save commit (owner call): day-surface edits open this same
  // sheet, but their saves stay silent — the origin travels in the payload.
  const editorOrigin =
    open && activeDrawer.name === "edit-transaction"
      ? activeDrawer.origin
      : null;

  const transaction = useLiveTransactionById(transactionId);
  const categories = useLiveCategories();
  const categoryTree = useLiveCategoryTree();
  const chips = useLiveLeafShortcuts(6);
  const settings = useLiveSettings();
  const closeDrawer = useAppStore((s) => s.closeDrawer);
  const getRepository = useCurrencyDraftRepository(open, settings, closeDrawer, true);
  // P0-12: two-tap destructive confirm warns (Tier 1 no-op off-Android).
  const haptics = useHapticFeedback();

  const [display, setDisplay] = useState("0");
  const [details, setDetails] = useState<DetailsState>({
    date: "",
    note: "",
    tags: [],
    recurrence: "none",
  });
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const drawerSessionRef = useRef(activeDrawer);
  const attemptRef = useRef(0);
  const draftVersionRef = useRef(0);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [amountEditing, setAmountEditing] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    null
  );
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [browseOpen, setBrowseOpen] = useState(false);
  const [openParentId, setOpenParentId] = useState<string | null>(null);
  const [hydratedId, setHydratedId] = useState<string | null>(null);
  const [hydratedVersion, setHydratedVersion] = useState<number | undefined>();

  const categoryId = selectedCategoryId ?? transaction?.categoryId ?? null;
  const category = categoryId
    ? categories?.find((item) => item.id === categoryId)
    : undefined;
  const parentCategory = category?.parentId
    ? categories?.find((item) => item.id === category.parentId)
    : undefined;
  const categoryLabel =
    transaction === undefined || categories === undefined
      ? "Loading category…"
      : category
        ? parentCategory
          ? `${parentCategory.name} › ${category.name}`
          : category.name
        : "Uncategorized";
  const title =
    transaction?.type === "income"
      ? "Edit income"
      : transaction?.type === "transfer"
        ? "Edit transfer"
        : "Edit expense";
  const symbol = currencySymbol(settings?.currencyCode ?? "USD");
  const detailSummary = [
    details.note.trim().length > 0 ? "Note" : null,
    details.tags.length > 0
      ? `${details.tags.length} tag${details.tags.length === 1 ? "" : "s"}`
      : null,
    details.recurrence !== "none" ? RECURRENCE_LABELS[details.recurrence] : null,
  ].filter((item): item is string => item !== null);

  // Hydrate editing state once per transaction (live updates to untouched
  // fields never clobber in-progress edits).
  useEffect(() => {
    if (!open) {
      setHydratedId(null);
      setDetailsOpen(false);
      setAmountEditing(false);
      setSelectedCategoryId(null);
      setCategoryPickerOpen(false);
      setBrowseOpen(false);
      setOpenParentId(null);
      setConfirmDelete(false);
      setSaving(false);
      return;
    }
    if (
      transaction === undefined ||
      transaction === null ||
      hydratedId === transaction.id
    ) {
      return;
    }
    setDisplay(toDisplay(transaction.amountCents));
    setDetails({
      date: transaction.date,
      note: transaction.note ?? "",
      tags: transaction.tags ?? [],
      recurrence:
        transaction.isRecurring && transaction.recurringFrequency
          ? transaction.recurringFrequency
          : "none",
    });
    setReceiptFile(null);
    setConfirmDelete(false);
    setSelectedCategoryId(transaction.categoryId);
    setCategoryPickerOpen(false);
    setBrowseOpen(false);
    setOpenParentId(null);
    // Reset only on a transaction switch while the drawer is already open;
    // a tap on the disclosure before the live query resolves must survive.
    if (hydratedId !== null && hydratedId !== transaction.id) {
      setDetailsOpen(false);
      setAmountEditing(false);
    }
    setHydratedId(transaction.id);
    setHydratedVersion(transaction.version);
  }, [open, transaction, hydratedId]);

  useEffect(() => {
    if (drawerSessionRef.current === activeDrawer) return;
    drawerSessionRef.current = activeDrawer;
    attemptRef.current += 1;
  }, [activeDrawer]);

  /** Boundary guard mirroring FR-LOG-04. */
  const invalid =
    display.length === 0 ||
    parseAmountToCents(display) === null ||
    !/^\d{4}-\d{2}-\d{2}$/.test(details.date) ||
    details.note.length > 500 ||
    details.tags.length > 5;
  // Never leave a dead Save with the reason hidden inside a collapsed panel.
  const hiddenDetailsInvalid =
    !detailsOpen && (details.note.length > 500 || details.tags.length > 5);

  async function commitEdit(
    repository: IExpenseRepository,
    proposal: EditProposal,
    drawerSession: ActiveDrawer
  ): Promise<void> {
    try {
      const saved = await repository.updateTransaction(
        proposal.transactionId,
        {
          amountCents: proposal.amountCents,
          date: proposal.date,
          ...(proposal.categoryId !== null &&
          proposal.categoryId !== proposal.originalCategoryId
            ? { categoryId: proposal.categoryId }
            : {}),
          note: proposal.note,
          tags: proposal.tags,
          isRecurring: proposal.isRecurring,
          recurringFrequency: proposal.recurringFrequency,
        },
        proposal.hydratedVersion
      );
      if (useAppStore.getState().activeDrawer === drawerSession) closeDrawer();
      // Ledger saves commit like Quick-Log; day-surface saves stay silent.
      if (editorOrigin === "ledger") haptics.commit();
      void savedOverspendNotice(repository, saved, {
        currencyCode: settings?.currencyCode ?? "USD",
        currencyRevision: settings?.currencyRevision,
      }, proposal.original).then((description) => {
        toast.success("Changes saved", { description });
      });
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not save changes.");
    }
  }

  async function handleSave(): Promise<void> {
    if (
      transactionId === null ||
      transaction === null ||
      transaction === undefined ||
      invalid ||
      savingRef.current
    ) {
      return;
    }
    const cents = parseAmountToCents(display);
    if (cents === null || cents <= 0) return;

    const proposal: EditProposal = {
      transactionId,
      amountCents: cents,
      date: details.date,
      categoryId: selectedCategoryId ?? transaction.categoryId,
      originalCategoryId: transaction.categoryId,
      note: details.note.length > 0 ? details.note : undefined,
      tags: details.tags.length > 0 ? details.tags : undefined,
      isRecurring: details.recurrence !== "none",
      recurringFrequency:
        details.recurrence === "none"
          ? undefined
          : (details.recurrence as Exclude<RecurrenceChoice, "none">),
      hydratedVersion,
      original: transaction,
    };

    const drawerSession = useAppStore.getState().activeDrawer;
    const attempt = ++attemptRef.current;
    const draftVersion = draftVersionRef.current;
    savingRef.current = true;
    setSaving(true);
    try {
      const repository = await getRepository();
      if (
        attempt !== attemptRef.current ||
        draftVersion !== draftVersionRef.current ||
        useAppStore.getState().activeDrawer !== drawerSession
      ) {
        return;
      }
      await commitEdit(repository, proposal, drawerSession);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not save changes.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function invalidateDraft(): void {
    draftVersionRef.current += 1;
  }

  async function handleDelete(): Promise<void> {
    if (
      savingRef.current ||
      transactionId === null ||
      transaction === null ||
      transaction === undefined
    ) {
      return;
    }
    haptics.error();
    closeDrawer();
    const repository = await getRepository();
    deleteWithUndo(repository, transaction, { toast });
  }

  function toggleAmountEditing(): void {
    const next = !amountEditing;
    haptics.tap();
    setAmountEditing(next);
    if (next) {
      setDetailsOpen(false);
      setCategoryPickerOpen(false);
      setBrowseOpen(false);
      setOpenParentId(null);
    }
  }

  function toggleDetails(): void {
    const next = !detailsOpen;
    haptics.tap();
    setDetailsOpen(next);
    if (next) {
      setAmountEditing(false);
      setCategoryPickerOpen(false);
      setBrowseOpen(false);
      setOpenParentId(null);
    }
  }

  function toggleCategoryPicker(): void {
    const next = !categoryPickerOpen;
    haptics.tap();
    setCategoryPickerOpen(next);
    setBrowseOpen(false);
    setOpenParentId(null);
    if (next) {
      setAmountEditing(false);
      setDetailsOpen(false);
    }
  }

  function closeCategoryPicker(): void {
    haptics.tap();
    setCategoryPickerOpen(false);
    setBrowseOpen(false);
    setOpenParentId(null);
  }

  function selectCategory(nextCategoryId: string): void {
    if (savingRef.current) return;
    haptics.tap();
    invalidateDraft();
    setSelectedCategoryId(nextCategoryId);
    setCategoryPickerOpen(false);
    setBrowseOpen(false);
    setOpenParentId(null);
  }

  return (
    <SheetShell
      open={open}
      onOpenChange={(next) => {
        if (!next) closeDrawer();
      }}
      title="Edit transaction"
    >
      {open && <CurrencyEntryGate>
      <div className="flex min-h-full flex-col gap-stack-gap px-container-margin pt-2">
        {transaction === null ? (
          <p className="py-6 text-center text-body text-text-secondary">
            This transaction no longer exists.
          </p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-title text-text-primary">{title}</h2>
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  closeDrawer();
                }}
                aria-label="Close edit sheet"
                data-testid="edit-close"
                className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-text-secondary transition-colors hover:bg-hairline hover:text-text-primary"
              >
                <X size={18} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={toggleAmountEditing}
              aria-expanded={amountEditing}
              aria-controls="edit-keypad"
              aria-label={`Amount ${symbol}${display}. ${
                amountEditing ? "Close keypad" : "Edit amount"
              }`}
              data-testid="edit-amount-display"
              className="mx-auto -mt-1 flex min-h-14 items-baseline gap-1.5 rounded-2xl px-3 py-1 text-text-primary transition-colors active:bg-hairline"
            >
              <span
                aria-hidden="true"
                className="text-[26px] font-semibold text-text-secondary"
              >
                {symbol}
              </span>
              <span
                aria-hidden="true"
                className="text-[48px] font-bold leading-none tracking-tight tabular"
              >
                {display}
              </span>
              <span aria-hidden="true" className="ml-0.5 text-text-secondary">
                {amountEditing ? (
                  <ChevronUp size={18} strokeWidth={1.5} />
                ) : (
                  <Pencil size={15} strokeWidth={1.5} />
                )}
              </span>
            </button>

            <div
              id="edit-keypad"
              data-testid="edit-keypad"
              hidden={!amountEditing}
            >
              <NumpadKeypad
                display={display}
                onDisplayChange={(next) => {
                  invalidateDraft();
                  setDisplay(next);
                }}
                compact
              />
            </div>

            <div className="flex flex-col items-start gap-2">
              <button
                type="button"
                onClick={toggleCategoryPicker}
                aria-expanded={categoryPickerOpen}
                aria-controls="edit-category-picker"
                aria-label={`Change category. Current: ${categoryLabel}`}
                data-testid="edit-category"
                title={categoryLabel}
                className={cn(
                  "flex min-h-12 w-full items-center gap-2 rounded-full border bg-card px-3 text-left text-body transition-colors",
                  categoryPickerOpen
                    ? "border-accent"
                    : "border-hairline hover:border-hairline/80"
                )}
              >
                {category && (
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: category.colorHex }}
                    aria-hidden="true"
                  />
                )}
                <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
                  {category && parentCategory ? (
                    <>
                      <span className="truncate text-text-secondary">
                        {parentCategory.name} ›{" "}
                      </span>
                      <span className="truncate font-semibold text-text-primary">
                        {category.name}
                      </span>
                    </>
                  ) : (
                    <span
                      className={cn(
                        "truncate",
                        category
                          ? "font-semibold text-text-primary"
                          : "text-text-secondary"
                      )}
                    >
                      {categoryLabel}
                    </span>
                  )}
                </span>
                <span
                  aria-hidden="true"
                  className="flex shrink-0 items-center gap-1.5 text-text-secondary"
                >
                  <Pencil size={14} strokeWidth={1.5} />
                </span>
              </button>

              {categoryPickerOpen && (
                <div
                  id="edit-category-picker"
                  data-testid="edit-category-picker"
                  role="group"
                  aria-label="Choose a category"
                  className="w-full rounded-card border border-hairline bg-card p-card-padding"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-[12px] font-semibold uppercase text-text-secondary">
                      Choose category
                    </p>
                    <button
                      type="button"
                      onClick={closeCategoryPicker}
                      data-testid="edit-category-cancel"
                      className="min-h-11 px-2 text-[12px] font-semibold text-text-secondary"
                    >
                      Cancel
                    </button>
                  </div>

                  {browseOpen ? (
                    <CategoryBrowser
                      tree={categoryTree}
                      openParentId={openParentId}
                      onOpenParent={setOpenParentId}
                      onSelectLeaf={selectCategory}
                    />
                  ) : (
                    <SmartLeafChips
                      chips={chips}
                      selectedId={categoryId}
                      onSelect={(next) => selectCategory(next.id)}
                      inset
                    />
                  )}

                  <button
                    type="button"
                    data-testid="edit-category-browse-toggle"
                    aria-pressed={browseOpen}
                    onClick={() => {
                      haptics.tap();
                      setBrowseOpen((next) => !next);
                      setOpenParentId(null);
                    }}
                    className="mx-auto mt-2 flex min-h-11 items-center gap-1.5 rounded-full border border-hairline px-3 text-[12px] font-semibold text-text-secondary transition-colors hover:text-text-primary"
                  >
                    <LayoutGrid
                      size={13}
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    {browseOpen
                      ? "Back to quick categories"
                      : "Browse all categories"}
                  </button>
                </div>
              )}

              <TransactionDateChip
                value={details.date}
                onChange={(date) => {
                  invalidateDraft();
                  setDetails((cur) => ({ ...cur, date }));
                }}
              />
            </div>

            <button
              type="button"
              onClick={toggleDetails}
              aria-expanded={detailsOpen}
              aria-controls="edit-details-panel"
              data-testid="edit-details-toggle"
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-1 text-left"
            >
              <span className="min-w-0">
                <span className="flex items-center gap-2 text-body text-text-primary">
                  {detailsOpen
                    ? "Hide details"
                    : detailSummary.length > 0
                      ? "Details"
                      : "Add details"}
                  {!detailsOpen && detailSummary.length === 0 && (
                    <span className="text-[12px] text-text-secondary">
                      Optional
                    </span>
                  )}
                </span>
                {!detailsOpen && detailSummary.length > 0 && (
                  <span className="mt-0.5 block truncate text-[12px] text-text-secondary">
                    {detailSummary.join(" · ")}
                  </span>
                )}
              </span>
              <ChevronDown
                size={16}
                strokeWidth={1.5}
                aria-hidden="true"
                className={cn(
                  "shrink-0 text-text-secondary transition-transform",
                  detailsOpen && "rotate-180"
                )}
              />
            </button>

            <div
              id="edit-details-panel"
              data-testid="edit-details-panel"
              hidden={!detailsOpen}
              className="pr-0.5"
            >
              <TransactionDetailsFields
                state={details}
                onChange={(next) => {
                  invalidateDraft();
                  setDetails((cur) => ({ ...cur, ...next }));
                }}
                receiptFile={receiptFile}
                onReceiptFileChange={(file) => {
                  invalidateDraft();
                  setReceiptFile(file);
                }}
                onError={() => undefined}
                showDate={false}
              />
            </div>

            {hiddenDetailsInvalid && (
              <p role="alert" className="text-[12px] text-coral">
                Details need attention — open the details panel to fix them.
              </p>
            )}

            <div className="sticky bottom-0 z-10 -mx-container-margin mt-auto border-t border-hairline bg-canvas px-container-margin pb-3 pt-3">
              {confirmDelete ? (
                <div
                  className="flex flex-col gap-2"
                  data-testid="delete-confirm-group"
                >
                  <p className="text-center text-[12px] text-text-secondary">
                    Delete this expense? Undo is available for 5 seconds.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleDelete}
                      data-testid="delete-confirm-yes"
                      className="min-h-12 flex-1 rounded-xl bg-coral/15 text-body font-semibold text-coral"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="min-h-12 flex-1 rounded-xl border border-hairline text-body text-text-secondary"
                    >
                      Keep it
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <GlassButton
                    variant="solid"
                    className="min-h-12 flex-1"
                    disabled={invalid || saving}
                    aria-busy={saving}
                    onClick={() => void handleSave()}
                    data-testid="edit-save"
                  >
                    Save changes
                  </GlassButton>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    aria-label="Delete expense"
                    data-testid="delete-start"
                    disabled={saving}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-hairline text-coral transition-colors hover:bg-coral/10 disabled:opacity-40"
                  >
                    <Trash2 size={18} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
      </CurrencyEntryGate>}
    </SheetShell>
  );
}
