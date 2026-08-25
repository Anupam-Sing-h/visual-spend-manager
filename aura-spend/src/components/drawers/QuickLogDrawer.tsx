"use client";

import { useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { CalendarDays, LayoutGrid } from "lucide-react";
import { SheetShell } from "./SheetShell";
import { SmartLeafChips } from "./SmartLeafChips";
import { NumpadKeypad } from "./NumpadKeypad";
import { CategoryBrowser } from "./CategoryBrowser";
import {
  useLiveCategoryTree,
  useLiveLeafShortcuts,
  useLiveSettings,
} from "@/services/storage/live";
import { useRepository } from "@/components/providers/StorageProvider";
import { useAppStore } from "@/stores/useAppStore";
import { useHapticFeedback } from "@/hooks/useHapticFeedback";
import { parseAmountToCents } from "@/utils/money";
import { cn } from "@/lib/cn";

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
 * Save pipeline (I20): the drawer closes and the commit haptic fires
 * IMMEDIATELY; the repository write runs fire-and-forget while the live
 * seam repaints the grid/KPIs — optimistic paint well under 400 ms.
 * The amount string reaches integer cents exclusively through
 * `parseAmountToCents` (no float parsing anywhere on this path).
 */
export function QuickLogDrawer() {
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const open = activeDrawer?.name === "quick-log";
  const prefillDate = open && activeDrawer.name === "quick-log"
    ? activeDrawer.prefillDate
    : undefined;

  const [display, setDisplay] = useState("0");
  // Fresh amount on every open — no stale carry-over between sessions.
  useEffect(() => {
    if (open) setDisplay("0");
  }, [open]);

  const chips = useLiveLeafShortcuts(6);
  const categoryTree = useLiveCategoryTree();
  const settings = useLiveSettings();
  const repository = useRepository();
  const haptics = useHapticFeedback();
  const activeDate = useAppStore((s) => s.activeDate);
  const closeDrawer = useAppStore((s) => s.closeDrawer);

  // Browse-picker navigation state (S03-T09): null = root level. Reset on
  // close; the AMOUNT deliberately survives breadcrumb back-tracking.
  const [browseOpen, setBrowseOpen] = useState(false);
  const [openParentId, setOpenParentId] = useState<string | null>(null);
  useEffect(() => {
    if (!open && browseOpen) {
      setBrowseOpen(false);
      setOpenParentId(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const targetDate = prefillDate ?? activeDate ?? currentIsoDate();
  const symbol = useMemo(
    () => currencySymbol(settings?.currencyCode ?? "USD"),
    [settings?.currencyCode]
  );

  async function saveWithCategory(categoryId: string): Promise<void> {
    const cents = parseAmountToCents(display);
    if (cents === null || cents <= 0) {
      haptics.error();
      return;
    }

    // Optimistic close + feedback NOW; write continues in the background.
    closeDrawer();
    haptics.commit();
    await repository.addTransaction({
      amountCents: cents,
      type: "expense",
      date: targetDate,
      time: currentClock(),
      categoryId,
      isRecurring: false,
    });
  }

  return (
    <SheetShell
      open={open}
      onOpenChange={(next) => {
        if (!next) closeDrawer();
      }}
      title="Add expense"
      description="Enter an amount, then tap a category to save"
    >
      <div className="flex flex-col gap-stack-gap px-container-margin pb-4 pt-3">
        {/* Date pill + amount display */}
        <div className="flex flex-col items-center">
          <span className="flex items-center gap-1.5 rounded-full border border-hairline bg-card px-3 py-1 text-[12px] text-text-secondary" suppressHydrationWarning>
            <CalendarDays size={13} strokeWidth={1.5} aria-hidden="true" />
            {format(parseISO(targetDate), "EEE, MMM d")}
          </span>
          <p
            className="mt-2 flex items-baseline gap-1 text-text-primary"
            data-testid="amount-display"
            aria-live="polite"
            aria-label={`Amount ${display}`}
          >
            <span className="text-currency text-text-secondary">{symbol}</span>
            <span className="text-[48px] font-bold leading-none tracking-tight tabular">
              {display}
            </span>
          </p>
        </div>

        {/* 2-tap fast path (chips segment) */}
        {browseOpen ? (
          <CategoryBrowser
            tree={categoryTree}
            openParentId={openParentId}
            onOpenParent={setOpenParentId}
            onSelectLeaf={(leafId) => void saveWithCategory(leafId)}
          />
        ) : (
          <SmartLeafChips
            chips={chips}
            onSelect={(category) => void saveWithCategory(category.id)}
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
            "mx-auto flex min-h-9 items-center gap-1.5 rounded-full border border-hairline px-3 text-[12px] font-semibold transition-colors",
            browseOpen
              ? "border-accent text-accent"
              : "text-text-secondary hover:text-text-primary"
          )}
        >
          <LayoutGrid size={13} strokeWidth={1.5} aria-hidden="true" />
          {browseOpen ? "Back to quick categories" : "Browse all categories"}
        </button>

        <NumpadKeypad display={display} onDisplayChange={setDisplay} />
      </div>
    </SheetShell>
  );
}
