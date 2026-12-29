"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { AlertTriangle, CalendarDays, ChevronDown, LayoutGrid } from "lucide-react";
import { SheetShell } from "./SheetShell";
import { CurrencyEntryGate } from "@/components/onboarding/CurrencyEntryGate";
import { SmartLeafChips } from "./SmartLeafChips";
import { NumpadKeypad } from "./NumpadKeypad";
import { CategoryBrowser } from "./CategoryBrowser";
import {
  TransactionDetailsFields,
  type DetailsState,
  type RecurrenceChoice,
} from "./TransactionDetailsFields";
import {
  useLiveCategoryTree,
  useLiveLeafShortcuts,
  useLiveSettings,
} from "@/services/storage/live";
import { useCurrencyDraftRepository } from "@/hooks/useCurrencyDraftRepository";
import { ensureSystemCategory } from "@/services/storage/systemCategory";
import type { IExpenseRepository } from "@/services/storage/IExpenseRepository";
import { savedOverspendNotice } from "@/lib/overspendNotice";
import { useAppStore, type ActiveDrawer } from "@/stores/useAppStore";
import { useHapticFeedback } from "@/hooks/useHapticFeedback";
import { formatCents, parseAmountToCents, type SupportedCurrency } from "@/utils/money";
import { shouldConfirmLargeAmount } from "@/utils/largeAmountConfirm";
import { Money } from "@/components/common/Money";
import { cn } from "@/lib/cn";
import { toast } from "@/lib/toast";
import { announceSavedWithUndo, savedToastMessage } from "@/lib/saveWithUndo";

interface QuickLogProposal {
  amountCents: number;
  date: string;
  categoryId: string | null;
  note?: string;
  tags?: string[];
  isRecurring: boolean;
  recurringFrequency?: Exclude<RecurrenceChoice, "none">;
  receipt: File | null;
}

interface PendingLargeConfirm {
  proposal: QuickLogProposal;
  categoryLabel: string;
}

function currentIsoDate(): string {
  return format(new Date(), "yyyy-MM-dd");
}

function currentClock(): string {
  return format(new Date(), "HH:mm");
}

/** Currency symbol via Intl parts — no manual symbol maps (FR-SET-03). */
function currencySymbol(currencyCode: "USD" | "EUR" | "GBP" | "INR"): string {
  const parts = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currencyCode,
  }).formatToParts(0);
  return parts.find((part) => part.type === "currency")?.value ?? "$";
}

/**
 * Quick-Log drawer — THE flagship flow (PRD FR-LOG-02/06 · I15 · stitch
 * screens 4–5). Amount → top-6 chip = SAVED. Two taps, zero forms.
 *
 * The amount string reaches integer cents exclusively through
 * `parseAmountToCents` (no float parsing anywhere on this path).
 */
export function QuickLogDrawer() {
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const open = activeDrawer?.name === "quick-log";
  const prefillDate = open && activeDrawer.name === "quick-log"
    ? activeDrawer.prefillDate
    : undefined;
  // P1-08b: onboarding hands over the chosen category.
  const prefillCategoryId = open && activeDrawer.name === "quick-log"
    ? activeDrawer.prefillCategoryId
    : undefined;

  const [display, setDisplay] = useState("0");
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const drawerSessionRef = useRef(activeDrawer);
  const attemptRef = useRef(0);
  const draftVersionRef = useRef(0);
  // P1-10: digit enter/exit overlay + invalid shake. The exiting value
  // lingers 130 ms under the entering one; each rejected press remounts
  // the amount (key bump) to replay the shake.
  const [prevDisplay, setPrevDisplay] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const displayRef = useRef("0");
  const exitTimer = useRef<number | null>(null);

  useEffect(() => {
    const old = displayRef.current;
    if (old === display) return;
    displayRef.current = display;
    setPrevDisplay(old);
    if (exitTimer.current !== null) window.clearTimeout(exitTimer.current);
    exitTimer.current = window.setTimeout(() => setPrevDisplay(null), 130);
    return () => {
      if (exitTimer.current !== null) window.clearTimeout(exitTimer.current);
    };
  }, [display]);
  // Fresh amount on every open — no stale carry-over between sessions.
  useEffect(() => {
    if (open) setDisplay("0");
  }, [open]);

  useEffect(() => {
    if (drawerSessionRef.current === activeDrawer) return;
    drawerSessionRef.current = activeDrawer;
    attemptRef.current += 1;
    setPendingConfirm(null);
    returnFocusRef.current = null;
  }, [activeDrawer]);

  const chips = useLiveLeafShortcuts(6);
  const categoryTree = useLiveCategoryTree();
  const settings = useLiveSettings();
  const haptics = useHapticFeedback();
  const closeDrawer = useAppStore((s) => s.closeDrawer);
  const getRepository = useCurrencyDraftRepository(open, settings, closeDrawer, true);

  // P0-03: the FAB / manifest shortcut open on TODAY. Only day contexts
  // (day sheet, timeline) pass an explicit date — the last viewed day is
  // never inherited silently. Re-evaluated per render, so midnight rolls over.
  const todayIso = currentIsoDate();
  const targetDate = prefillDate ?? todayIso;
  const isToday = targetDate === todayIso;
  const symbol = useMemo(
    () => currencySymbol(settings?.currencyCode ?? "USD"),
    [settings?.currencyCode]
  );

  // Browse-picker navigation state (S03-T09): null = root level. Reset on
  // close; the AMOUNT deliberately survives breadcrumb back-tracking.
  const [browseOpen, setBrowseOpen] = useState(false);
  const [openParentId, setOpenParentId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);

  // Details expander (S03-T10) — collapsed by default: the fast path never
  // requires a single extra tap.
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingLargeConfirm | null>(null);
  const confirmCancelRef = useRef<HTMLButtonElement>(null);
  const saveButtonRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  function initialDetails(dateIso: string): DetailsState {
    return { date: dateIso, note: "", tags: [], recurrence: "none" };
  }
  const [details, setDetails] = useState<DetailsState>(() =>
    initialDetails(targetDate)
  );

  useEffect(() => {
    if (open) {
      setDetails(initialDetails(targetDate));
      setReceiptFile(null);
      setDetailsOpen(false);
      setBrowseOpen(false);
      setOpenParentId(null);
      setSelectedCategoryId(prefillCategoryId ?? null);
      setPendingConfirm(null);
      returnFocusRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Clear any pending confirmation if vault currency or threshold updates live.
  useEffect(() => {
    setPendingConfirm(null);
  }, [
    settings?.currencyCode,
    settings?.currencyRevision,
    settings?.largeAmountConfirmThresholdCents,
  ]);

  // Focus the safe cancel action once confirmation mounts so accidental
  // double-taps or repeated Enter presses cannot bypass the warning.
  useEffect(() => {
    if (pendingConfirm === null) return;
    const rafId = window.requestAnimationFrame(() => {
      confirmCancelRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [pendingConfirm]);

  /** Boundary guard mirroring FR-LOG-04 — save stays blocked while red. */
  const detailsInvalid =
    details.note.length > 500 || details.tags.length > 5;

  function invalidateDraft(): void {
    draftVersionRef.current += 1;
    setPendingConfirm(null);
  }

  function patchDetails(next: Partial<DetailsState>): void {
    invalidateDraft();
    setDetails((current) => ({ ...current, ...next }));
  }

  function categoryNameFor(categoryId: string): string | undefined {
    const chip = chips?.find((c) => c.id === categoryId);
    if (chip) return chip.name;
    const stack = [...(categoryTree ?? [])];
    while (stack.length > 0) {
      const node = stack.pop()!;
      if (node.id === categoryId) return node.name;
      stack.push(...node.children);
    }
    return undefined;
  }

  async function commitQuickLog(
    repository: IExpenseRepository,
    proposal: QuickLogProposal,
    drawerSession: ActiveDrawer
  ): Promise<void> {
    const category = proposal.categoryId
      ? { id: proposal.categoryId, name: categoryNameFor(proposal.categoryId) }
      : await ensureSystemCategory(repository);
    if (useAppStore.getState().activeDrawer !== drawerSession) return;
    const saved = await repository.addTransaction({
      amountCents: proposal.amountCents,
      type: "expense",
      date: proposal.date,
      time: currentClock(),
      categoryId: category.id,
      note: proposal.note,
      tags: proposal.tags,
      isRecurring: proposal.isRecurring,
      recurringFrequency: proposal.recurringFrequency,
    });
    if (useAppStore.getState().activeDrawer === drawerSession) {
      setPendingConfirm(null);
      closeDrawer();
    }
    haptics.commit();
    // P1-05 log→land: stamp the landing date for the target cell's pulse.
    useAppStore.getState().markLogged(proposal.date);
    // Receipt attaches after the owning row exists; intake guards already ran.
    if (proposal.receipt !== null) {
      await repository.attachReceipt(
        saved.id,
        proposal.receipt,
        proposal.receipt.type
      );
    }
    void savedOverspendNotice(repository, saved, {
      currencyCode: settings?.currencyCode ?? "USD",
      currencyRevision: settings?.currencyRevision,
    }).then((description) => {
      // P0-03: say what landed where, with a 5 s Undo (no extra taps).
      announceSavedWithUndo(
        repository,
        saved,
        savedToastMessage(
          formatCents(
            proposal.amountCents,
            (settings?.currencyCode ?? "USD") as SupportedCurrency
          ),
          category.name ?? categoryNameFor(category.id),
          proposal.date,
          currentIsoDate()
        ),
        { toast: (message, options) => {
          const state = useAppStore.getState();
          const offscreen = window.location.pathname !== "/" || (state.viewMode === "month"
            ? state.activeMonth !== proposal.date.slice(0, 7)
            : state.activeDate !== proposal.date);
          toast(message, {
            ...options,
            description,
            ...(offscreen ? { cancel: {
              label: "View saved day",
              onClick: () => {
                useAppStore.getState().setActiveDate(proposal.date);
                useAppStore.getState().setViewMode("month");
                if (window.location.pathname !== "/") window.location.assign("/");
              },
            } } : {}),
          });
        } }
      );
    });
  }

  function buildProposal(cents: number, categoryId: string | null): QuickLogProposal {
    return {
      amountCents: cents,
      date: detailsOpen ? details.date : targetDate,
      categoryId,
      note: details.note.length > 0 ? details.note : undefined,
      tags: details.tags.length > 0 ? details.tags : undefined,
      isRecurring: details.recurrence !== "none",
      recurringFrequency:
        details.recurrence === "none"
          ? undefined
          : (details.recurrence as Exclude<RecurrenceChoice, "none">),
      receipt: receiptFile,
    };
  }

  async function executeProposal(proposal: QuickLogProposal): Promise<void> {
    if (savingRef.current) return;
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
      await commitQuickLog(repository, proposal, drawerSession);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not save expense.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function saveWithCategory(categoryId?: string): Promise<void> {
    if (savingRef.current) return;
    const cents = parseAmountToCents(display);
    if (cents === null || cents <= 0) {
      haptics.error();
      return;
    }
    if (detailsInvalid || settings === undefined) {
      haptics.error();
      return;
    }

    const proposal = buildProposal(cents, categoryId ?? null);
    if (shouldConfirmLargeAmount(cents, settings)) {
      const activeEl = document.activeElement;
      returnFocusRef.current =
        activeEl instanceof HTMLElement && activeEl !== document.body
          ? activeEl
          : null;
      haptics.tap();
      setPendingConfirm({
        proposal,
        categoryLabel:
          proposal.categoryId === null
            ? "Uncategorized"
            : (categoryNameFor(proposal.categoryId) ?? "Selected category"),
      });
      return;
    }

    await executeProposal(proposal);
  }

  function cancelPendingConfirm(): void {
    if (savingRef.current) return;
    haptics.tap();
    setPendingConfirm(null);
    const restoreTarget = returnFocusRef.current;
    returnFocusRef.current = null;
    window.requestAnimationFrame(() => {
      const target =
        restoreTarget?.isConnected && !restoreTarget.hasAttribute("disabled")
          ? restoreTarget
          : saveButtonRef.current;
      target?.focus();
    });
  }

  async function confirmPendingSave(): Promise<void> {
    if (savingRef.current || pendingConfirm === null) return;
    await executeProposal(pendingConfirm.proposal);
  }

  const handleCategorySelection = (categoryId: string) => {
    if (savingRef.current) return;
    invalidateDraft();
    const cents = parseAmountToCents(display);
    if (
      cents === null ||
      cents <= 0 ||
      detailsInvalid ||
      !shouldConfirmLargeAmount(cents, settings)
    ) {
      setSelectedCategoryId(categoryId);
    }
    void saveWithCategory(categoryId);
  };

  const displayCents = parseAmountToCents(display);
  const saveCurrency = (settings?.currencyCode ?? "USD") as SupportedCurrency;

  return (
    <SheetShell
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setPendingConfirm(null);
          closeDrawer();
        }
      }}
      onEscapeKeyDown={(event) => {
        if (pendingConfirm === null) return;
        event.preventDefault();
        cancelPendingConfirm();
      }}
      title="Add expense"
      description="Enter an amount, then tap a category or Save"
    >
      {open && <CurrencyEntryGate>
      {pendingConfirm !== null && (
        <section
          data-testid="large-amount-confirm"
          aria-labelledby="large-amount-confirm-title"
          className="flex flex-col gap-4 px-container-margin pb-6 pt-3"
        >
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--tint-amber-bg)] text-[var(--tint-amber-fg)]"
            >
              <AlertTriangle size={20} strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1">
              <h2
                id="large-amount-confirm-title"
                className="text-title font-semibold text-text-primary"
              >
                Confirm large expense?
              </h2>
              <p className="mt-1 text-body text-text-secondary">
                This amount meets or exceeds your quick-log confirmation limit.
              </p>
            </div>
          </div>

          <div className="rounded-card border border-hairline bg-card p-card-padding space-y-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-label uppercase tracking-wider text-text-secondary font-semibold">
                Amount
              </span>
              <span
                data-testid="large-amount-confirm-amount"
                className="text-[28px] font-bold leading-none tabular text-text-primary"
              >
                <Money
                  cents={pendingConfirm.proposal.amountCents}
                  currency={saveCurrency}
                  precision="exact"
                />
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-hairline pt-2.5 text-body">
              <span className="text-text-secondary">Category</span>
              <span
                data-testid="large-amount-confirm-category"
                className="font-semibold text-text-primary text-right truncate"
              >
                {pendingConfirm.categoryLabel}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-hairline pt-2.5 text-body">
              <span className="text-text-secondary">Date</span>
              <span className="font-medium text-text-primary">
                {pendingConfirm.proposal.date === todayIso
                  ? `Today · ${format(parseISO(pendingConfirm.proposal.date), "EEE, MMM d")}`
                  : format(parseISO(pendingConfirm.proposal.date), "EEE, MMM d")}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              data-testid="large-amount-confirm-save"
              disabled={saving}
              aria-busy={saving}
              onClick={() => void confirmPendingSave()}
              className="flex min-h-12 w-full items-center justify-center rounded-xl bg-accent px-4 text-body font-semibold text-on-accent shadow-md transition-all active:scale-(--press-scale) disabled:opacity-40"
            >
              {saving ? "Saving..." : "Confirm & Save"}
            </button>
            <button
              ref={confirmCancelRef}
              type="button"
              data-testid="large-amount-confirm-cancel"
              disabled={saving}
              onClick={cancelPendingConfirm}
              className="flex min-h-11 w-full items-center justify-center rounded-xl border border-hairline bg-card px-4 text-body font-medium text-text-primary transition-colors hover:bg-hairline/40 disabled:opacity-40"
            >
              Back to edit
            </button>
          </div>
        </section>
      )}
      <div
        aria-hidden={pendingConfirm !== null || undefined}
        className={cn(
          "flex flex-col gap-stack-gap px-container-margin pb-4 pt-3",
          pendingConfirm !== null && "hidden"
        )}
      >
        {/* Date pill + amount display */}
        <div className="flex flex-col items-center">
          <span
            data-testid="quick-log-date"
            data-today={isToday ? "true" : "false"}
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px]",
              // Not-today is emphasised so a back-dated log is never a surprise.
              isToday
                ? "border-hairline bg-card text-text-secondary"
                : "border-accent bg-card font-semibold text-text-primary"
            )}
            suppressHydrationWarning
          >
            <CalendarDays size={13} strokeWidth={1.5} aria-hidden="true" />
            {isToday ? "Today · " : null}
            {format(parseISO(targetDate), "EEE, MMM d")}
            {isToday ? null : <span className="sr-only"> (not today)</span>}
          </span>
          <p
            key={shakeKey}
            className={cn("mt-2 flex items-baseline gap-1 text-text-primary", shakeKey > 0 && "shake")}
            data-testid="amount-display"
            aria-live="polite"
            aria-label={`Amount ${display}`}
          >
            <span className="text-currency text-text-secondary">{symbol}</span>
            <span className="relative inline-block text-[48px] font-bold leading-none tracking-tight tabular">
              <span key={display} className="digit-enter">
                {display}
              </span>
              {prevDisplay !== null && prevDisplay !== display && (
                <span
                  key={`prev-${prevDisplay}`}
                  aria-hidden="true"
                  className="digit-exit absolute inset-0"
                >
                  {prevDisplay}
                </span>
              )}
            </span>
          </p>
        </div>

        <p className="text-center text-label text-text-secondary">
          Tap a category to save instantly, or use Save below.
        </p>
        {/* 2-tap fast path (chips segment) */}
        {browseOpen ? (
          <CategoryBrowser
            tree={categoryTree}
            openParentId={openParentId}
            onOpenParent={setOpenParentId}
            onSelectLeaf={(leafId) => handleCategorySelection(leafId)}
          />
        ) : (
          <SmartLeafChips
            chips={chips}
            selectedId={selectedCategoryId}
            onSelect={(category) => handleCategorySelection(category.id)}
          />
        )}

        {/* Segment switch: chips ⇄ full taxonomy browse (FR-LOG-03). */}
        <button
          type="button"
          data-testid="browse-toggle"
          onClick={() => {
            haptics.tap();
            setBrowseOpen((value) => !value);
          }}
          aria-pressed={browseOpen}
          className={cn(
            "mx-auto flex min-h-11 items-center gap-1.5 rounded-full border border-hairline px-3 text-[12px] font-semibold transition-colors",
            browseOpen
              ? "border-accent text-accent"
              : "text-text-secondary hover:text-text-primary"
          )}
        >
          <LayoutGrid size={13} strokeWidth={1.5} aria-hidden="true" />
          {browseOpen ? "Back to quick categories" : "Browse all categories"}
        </button>

        {/* Details expander — optional metadata, zero fast-path cost. */}
        <button
          type="button"
          data-testid="details-toggle"
          aria-expanded={detailsOpen}
          onClick={() => {
            haptics.tap();
            invalidateDraft();
            setDetailsOpen((value) => !value);
          }}
          className="mx-auto flex min-h-11 items-center gap-1 text-[12px] font-semibold text-text-secondary transition-colors hover:text-text-primary"
        >
          <ChevronDown
            size={14}
            strokeWidth={1.5}
            aria-hidden="true"
            className={detailsOpen ? "rotate-180 transition-transform" : "transition-transform"}
          />
          {detailsOpen ? "Hide details" : "Add details (optional)"}
        </button>

        {detailsOpen && (
          <div className="max-h-72 overflow-y-auto pr-0.5 transition-all">
            <TransactionDetailsFields
              state={details}
              onChange={patchDetails}
              receiptFile={receiptFile}
              onReceiptFileChange={(file) => {
                invalidateDraft();
                setReceiptFile(file);
              }}
              onError={haptics.error}
            />
          </div>
        )}

        <div className="w-full">
          <button
            ref={saveButtonRef}
            type="button"
            data-testid="quick-log-save-button"
            aria-busy={saving}
            onClick={() => void saveWithCategory(selectedCategoryId ?? undefined)}
            disabled={
              saving ||
              settings === undefined ||
              displayCents === null ||
              displayCents <= 0 ||
              detailsInvalid
            }
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-body font-semibold text-on-accent shadow-md transition-all active:scale-(--press-scale) disabled:opacity-40"
          >
            Save Expense{" "}
            {displayCents !== null && displayCents > 0 ? (
              <>(<Money cents={displayCents} currency={saveCurrency} precision="exact" />)</>
            ) : null}
          </button>
        </div>

        <div className="pb-8">
          <NumpadKeypad
            display={display}
            onDisplayChange={(next) => {
              invalidateDraft();
              setDisplay(next);
            }}
            onInvalidKey={() => setShakeKey((k) => k + 1)}
          />
        </div>
      </div>
      </CurrencyEntryGate>}
    </SheetShell>
  );
}
