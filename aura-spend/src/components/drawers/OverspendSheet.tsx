"use client";

import { useMemo, useState } from "react";
import { SheetShell } from "./SheetShell";
import { Money } from "@/components/common/Money";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import { useCategoryForest } from "@/hooks/useCategoryTree";
import { overBudgetParents } from "@/components/categories/categoryList";
import { displayCents } from "@/components/categories/displayCents";
import { useRepository } from "@/components/providers/StorageProvider";
import { useLiveSettings } from "@/services/storage/live";
import { useHapticFeedback } from "@/hooks/useHapticFeedback";
import { parseAmountToCents, type SupportedCurrency } from "@/utils/money";
import { useAppStore } from "@/stores/useAppStore";
import type { CategoryTreeItem, Cents } from "@/types/models";

/** "2026-08" -> "August 2026". Local copy of the reports formatter so the
 *  drawer chunk never imports the reports route (size discipline). */
function formatSheetMonth(yearMonth: string, locale = "en-US"): string {
  const year = Number(yearMonth.slice(0, 4));
  const month = Number(yearMonth.slice(5, 7));
  return new Date(year, month - 1, 1, 12, 0, 0).toLocaleString(locale, {
    month: "long",
    year: "numeric",
  });
}

/** Cap intake display (integer cents -> "42.5" / "42"). Local: the gated
 *  money utils must not grow new branches for this sheet. */
function capToDisplay(cents: Cents): string {
  const whole = Math.floor(cents / 100).toString();
  const frac = (cents % 100).toString().padStart(2, "0");
  return frac === "00" ? whole : `${whole}.${frac}`;
}

/**
 * One over-budget driver row with inline cap editing (P2-09).
 *
 * Raising the cap here repaints live: Dexie live queries push the new
 * rollup into every subscriber, so a fixed row drops out of the list on
 * its own and the KPI chip follows. The sheet stays open — no toast, no
 * navigation, nothing added to the log path (I15).
 */
function OverspendRow({
  item,
  currency,
}: {
  item: CategoryTreeItem;
  currency: SupportedCurrency;
}) {
  const getRepository = useRepository();
  const haptics = useHapticFeedback();
  const [editing, setEditing] = useState(false);
  const [capInput, setCapInput] = useState(() =>
    capToDisplay(item.totalBudgetCapCents)
  );
  const [saving, setSaving] = useState(false);

  const overCents = item.totalMonthlySpentCents - item.totalBudgetCapCents;

  const parsed: Cents | null =
    capInput.trim() === "" ? null : parseAmountToCents(capInput);
  // Empty clears the cap (same semantics as the category edit drawer);
  // non-empty must parse or Save stays disabled.
  const invalid = capInput.trim() !== "" && parsed === null;

  async function handleSave(): Promise<void> {
    if (invalid || saving) return;
    setSaving(true);
    try {
      const repository = await getRepository();
      await repository.updateCategoryNode(item.id, {
        monthlyBudgetCapCents:
          parsed === null ? (undefined as Cents | undefined) : parsed,
      });
      // P2-10 follow-up: cap saves commit like the ledger editor.
      haptics.commit();
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <li
      data-testid={`overspend-row-${item.id}`}
      className="rounded-card border border-hairline bg-card px-card-padding py-3"
    >
      <div className="flex items-center gap-3">
        <CategoryIconBadge
          icon={item.icon}
          colorHex={item.colorHex}
          size={40}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-body font-semibold text-text-primary">
            {item.name}
          </p>
          <p className="text-label tabular text-text-secondary currency-sensitive">
            <Money
              cents={displayCents(item.totalMonthlySpentCents)}
              currency={currency}
              precision="auto"
              srCents={item.totalMonthlySpentCents}
            />{" "}
            of{" "}
            <Money
              cents={displayCents(item.totalBudgetCapCents)}
              currency={currency}
              precision="auto"
              srCents={item.totalBudgetCapCents}
            />
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-body font-bold tabular text-coral currency-sensitive">
            <Money
              cents={displayCents(overCents)}
              currency={currency}
              precision="auto"
              srCents={overCents}
            />{" "}
            over
          </p>
          <button
            type="button"
            data-testid={`overspend-edit-${item.id}`}
            onClick={() => {
              setCapInput(capToDisplay(item.totalBudgetCapCents));
              setEditing((v) => !v);
            }}
            aria-expanded={editing}
            className="mt-0.5 min-h-11 px-2 text-label font-semibold text-accent"
          >
            {editing ? "Close" : "Edit cap"}
          </button>
        </div>
      </div>

      {editing && (
        <div className="mt-2 flex items-center gap-2 border-t border-hairline pt-3">
          <label
            htmlFor={`overspend-cap-${item.id}`}
            className="flex-1 text-label font-medium text-text-secondary"
          >
            Monthly cap — empty removes it
          </label>
          <div className="flex items-center gap-1 rounded-xl border border-hairline bg-canvas px-3 py-1.5 focus-within:border-accent">
            <span className="text-sm font-semibold text-text-secondary">
              {currency === "USD"
                ? "$"
                : currency === "EUR"
                  ? "€"
                  : currency === "GBP"
                    ? "£"
                    : "₹"}
            </span>
            <input
              id={`overspend-cap-${item.id}`}
              data-testid={`overspend-cap-${item.id}`}
              inputMode="decimal"
              value={capInput}
              onChange={(e) => setCapInput(e.target.value)}
              placeholder="0.00"
              aria-invalid={invalid || undefined}
              className="h-8 w-24 border-none bg-transparent text-right text-body font-semibold tabular text-text-primary focus:outline-none"
            />
          </div>
          <button
            type="button"
            data-testid={`overspend-save-${item.id}`}
            onClick={() => void handleSave()}
            disabled={invalid || saving}
            className="min-h-11 rounded-xl bg-accent px-4 text-body font-semibold text-on-accent disabled:opacity-40"
          >
            {saving ? "…" : "Save"}
          </button>
        </div>
      )}
    </li>
  );
}

/**
 * Budget quick-adjust sheet (P2-09 · PRD FR-CAL-05 follow-up).
 *
 * Opens from the collapsed KPI banner's over-budget chip and lists the
 * parent categories driving the month's overspend, biggest overage first,
 * each with inline cap editing. Hosted as a dynamic entry in AppDrawers
 * so none of this — forest query, badges, cap form — enters any route's
 * initial JS.
 */
export function OverspendSheet() {
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const closeDrawer = useAppStore((s) => s.closeDrawer);
  const open = activeDrawer?.name === "overspend";
  const month = activeDrawer?.name === "overspend" ? activeDrawer.month : undefined;

  // Hooks stay alive while closed (rules-of-hooks); undefined month builds
  // a zero-spend tree, so the closed sheet costs one cheap categories read.
  const forest = useCategoryForest(month);
  const settings = useLiveSettings();
  const currency: SupportedCurrency = settings?.currencyCode ?? "USD";

  const drivers = useMemo<CategoryTreeItem[] | undefined>(() => {
    if (!forest) return undefined;
    return overBudgetParents(forest.roots).sort(
      (a, b) =>
        b.totalMonthlySpentCents -
        b.totalBudgetCapCents -
        (a.totalMonthlySpentCents - a.totalBudgetCapCents) ||
        a.name.localeCompare(b.name)
    );
  }, [forest]);

  const totalOver = useMemo(
    () =>
      drivers === undefined
        ? null
        : drivers.reduce(
            (sum, d) => sum + (d.totalMonthlySpentCents - d.totalBudgetCapCents),
            0
          ),
    [drivers]
  );

  return (
    <SheetShell
      open={open}
      onOpenChange={(next) => {
        if (!next) closeDrawer();
      }}
      title="Over budget — quick adjust"
      description={
        month === undefined
          ? undefined
          : `Categories driving the ${formatSheetMonth(month)} overspend, with inline cap editing.`
      }
    >
      <div
        data-testid="overspend-sheet"
        className="flex flex-col gap-stack-gap px-container-margin pb-10 pt-2"
      >
        <div>
          <h2 className="text-title text-text-primary">Over budget</h2>
          <p className="mt-1 text-body tabular text-text-secondary currency-sensitive">
            {month !== undefined && (
              <>
                {formatSheetMonth(month)}
                {totalOver !== null && totalOver > 0 && (
                  <>
                    {" · "}
                    <span className="font-semibold text-coral">
                      <Money
                        cents={displayCents(totalOver)}
                        currency={currency}
                        precision="auto"
                        srCents={totalOver}
                      />{" "}
                      over
                    </span>
                  </>
                )}
              </>
            )}
          </p>
        </div>

        {drivers === undefined ? (
          <div
            role="status"
            aria-label="Loading overspend drivers"
            aria-busy="true"
            className="flex flex-col gap-2"
          >
            {[0, 1].map((i) => (
              <div
                key={i}
                aria-hidden="true"
                className="h-16 animate-pulse rounded-card border border-hairline bg-card"
              />
            ))}
          </div>
        ) : drivers.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <p className="text-body text-text-primary">
              Back on track — nothing is over budget.
            </p>
            <button
              type="button"
              onClick={closeDrawer}
              className="min-h-11 rounded-xl bg-accent px-6 text-body font-semibold text-on-accent"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            <ul className="flex flex-col gap-2">
              {drivers.map((item) => (
                <OverspendRow key={item.id} item={item} currency={currency} />
              ))}
            </ul>
            <button
              type="button"
              onClick={closeDrawer}
              className="min-h-11 rounded-xl border border-hairline bg-card px-4 py-2 text-body font-medium text-text-primary"
            >
              Done
            </button>
          </>
        )}
      </div>
    </SheetShell>
  );
}
