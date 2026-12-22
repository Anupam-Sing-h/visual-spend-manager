"use client";

import { useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { SheetShell } from "./SheetShell";
import { CurrencyEntryGate } from "@/components/onboarding/CurrencyEntryGate";
import { Money } from "@/components/common/Money";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import { useCategoryForest } from "@/hooks/useCategoryTree";
import { overTargetParents } from "@/components/categories/categoryList";
import { BudgetPlanSummary } from "@/components/categories/BudgetPlanSummary";
import { CategoryTargetDetails } from "@/components/categories/CategoryTargetDetails";
import { displayCents } from "@/components/categories/displayCents";
import { useCurrencyDraftRepository } from "@/hooks/useCurrencyDraftRepository";
import {
  useLiveBudgetForMonth,
  useLiveDailySpend,
  useLiveSettings,
} from "@/services/storage/live";
import { useHapticFeedback } from "@/hooks/useHapticFeedback";
import { parseAmountToCents, type SupportedCurrency } from "@/utils/money";
import { useAppStore } from "@/stores/useAppStore";
import type { AppSettingsRecord, CategoryTreeItem, Cents } from "@/types/models";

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
 * its own. Category caps do not change the overall monthly budget.
 * The sheet stays open — no toast, no
 * navigation, nothing added to the log path (I15).
 */
function OverspendRow({
  item,
  currency,
  settings,
  contributor = false,
}: {
  item: CategoryTreeItem;
  currency: SupportedCurrency;
  settings: AppSettingsRecord | undefined;
  contributor?: boolean;
}) {
  const haptics = useHapticFeedback();
  const [editing, setEditing] = useState(false);
  const getRepository = useCurrencyDraftRepository(editing, settings, () => setEditing(false));
  const [capInput, setCapInput] = useState(() =>
    item.monthlyBudgetCapCents === undefined || item.monthlyBudgetCapCents === 0
      ? ""
      : capToDisplay(item.monthlyBudgetCapCents)
  );
  const [saving, setSaving] = useState(false);
  const readOnly = item.systemKey !== undefined;

  const overCents = item.totalMonthlySpentCents - item.totalBudgetCapCents;

  const parsed: Cents | null =
    capInput.trim() === "" ? null : parseAmountToCents(capInput);
  // Empty clears the cap (same semantics as the category edit drawer);
  // non-empty must parse or Save stays disabled.
  const invalid = capInput.trim() !== "" && (parsed === null || parsed <= 0);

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
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not save the category cap.");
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
            {contributor ? "No category cap" : (
              <>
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
              </>
            )}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-body font-bold tabular text-coral currency-sensitive">
            <Money
              cents={displayCents(contributor ? item.totalMonthlySpentCents : overCents)}
              currency={currency}
              precision="auto"
              srCents={contributor ? item.totalMonthlySpentCents : overCents}
            />{" "}
            {contributor ? "spent" : "over"}
          </p>
          {!readOnly && (
            <button
              type="button"
              data-testid={`overspend-edit-${item.id}`}
              onClick={() => {
                setCapInput(
                  item.monthlyBudgetCapCents === undefined || item.monthlyBudgetCapCents === 0
                    ? ""
                    : capToDisplay(item.monthlyBudgetCapCents)
                );
                setEditing((v) => !v);
              }}
              aria-expanded={editing}
              className="mt-0.5 min-h-11 px-2 text-label font-semibold text-accent"
            >
              {editing ? "Close" : "Edit cap"}
            </button>
          )}
        </div>
      </div>

      <CategoryTargetDetails node={item} currency={currency} />
      {contributor && (
        <p className="mt-2 text-label text-text-secondary">
          Contributes to monthly overspend
        </p>
      )}

      {!readOnly && editing && (
        <div className="mt-2 flex items-center gap-2 border-t border-hairline pt-3">
          <label
            htmlFor={`overspend-cap-${item.id}`}
            className="flex-1 text-label font-medium text-text-secondary"
          >
            Own monthly cap — empty removes it; child caps stay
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

function MonthlyBudgetEditor({
  month,
  currency,
  settings,
}: {
  month: string;
  currency: SupportedCurrency;
  settings: AppSettingsRecord | undefined;
}) {
  const haptics = useHapticFeedback();
  const [editing, setEditing] = useState(false);
  const loadGeneration = useRef(0);
  const [loading, setLoading] = useState(false);
  const getRepository = useCurrencyDraftRepository(true, settings, () => {
    loadGeneration.current += 1;
    setEditing(false);
    setLoading(false);
  });
  const [input, setInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const parsed = parseAmountToCents(input);
  const invalid = parsed === null || parsed <= 0;

  async function toggleEdit(): Promise<void> {
    if (loading || saving) return;
    setError(null);
    if (editing) {
      setEditing(false);
      return;
    }
    setLoading(true);
    const generation = ++loadGeneration.current;
    try {
      // The live summary hook uses undefined for both loading and absence.
      // Await a repository read before prefilling so slow reads never look
      // like a missing cap; this also picks up the latest persisted value.
      const repository = await getRepository();
      const latest = await repository.getBudgetForMonth(month);
      if (generation !== loadGeneration.current) return;
      setInput(latest && latest.totalBudgetCapCents > 0 ? capToDisplay(latest.totalBudgetCapCents) : "");
      setEditing(true);
    } catch {
      if (generation === loadGeneration.current) {
        setError("Could not load the monthly budget. Please try again.");
      }
    } finally {
      if (generation === loadGeneration.current) setLoading(false);
    }
  }

  async function save(): Promise<void> {
    if (parsed === null || parsed <= 0 || saving) return;
    setSaving(true);
    setError(null);
    try {
      const repository = await getRepository();
      // Partial upsert preserves daily override/payday and other months.
      await repository.setMonthlyBudget({
        monthYear: month,
        totalBudgetCapCents: parsed,
      });
      haptics.commit();
      setEditing(false);
    } catch (cause) {
      setError(cause instanceof Error ? `Could not save the monthly budget. ${cause.message}` : "Could not save the monthly budget. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-3">
      <button
        type="button"
        data-testid="monthly-budget-edit"
        aria-expanded={editing}
        disabled={saving || loading}
        aria-busy={loading}
        onClick={() => void toggleEdit()}
        className="min-h-11 text-label font-semibold text-accent"
      >
        {loading ? "Loading monthly budget…" : editing ? "Cancel monthly budget edit" : "Edit monthly budget"}
      </button>
      {editing && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
          className="flex flex-col gap-2"
        >
          <label htmlFor="overspend-monthly-budget" className="text-label text-text-secondary">
            Overall monthly budget ({currency})
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="overspend-monthly-budget"
              data-testid="monthly-budget-input"
              inputMode="decimal"
              value={input}
              disabled={saving}
              onChange={(event) => {
                setInput(event.target.value);
                setError(null);
              }}
              aria-invalid={invalid || undefined}
              aria-describedby="monthly-budget-help"
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-hairline bg-canvas px-3 text-body tabular text-text-primary"
            />
            <button
              type="submit"
              data-testid="monthly-budget-save"
              disabled={invalid || saving}
              className="min-h-11 rounded-xl bg-accent px-4 text-label font-semibold text-on-accent disabled:opacity-40"
            >
              {saving ? "Saving…" : "Save monthly budget"}
            </button>
          </div>
          <p id="monthly-budget-help" className="text-label text-text-secondary">
            Enter an amount greater than zero. Category targets sit inside this ceiling; saving never changes them.
          </p>
        </form>
      )}
      {error && <p role="alert" className="text-label text-coral">{error}</p>}
    </div>
  );
}

/**
 * Budget quick-adjust sheet (P2-09 · PRD FR-CAL-05 follow-up).
 *
 * Opens from the collapsed KPI banner's over-budget chip and lists the
 * overall monthly budget plus capped and uncapped category contributors,
 * each with inline cap editing. Hosted as a dynamic entry in AppDrawers
 * so none of this — forest query, badges, cap form — enters any route's
 * initial JS.
 */
export function OverspendSheet() {
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const closeDrawer = useAppStore((s) => s.closeDrawer);
  const open = activeDrawer?.name === "overspend";
  const month = activeDrawer?.name === "overspend" ? activeDrawer.month : undefined;

  return (
    <SheetShell
      open={open}
      onOpenChange={(next) => {
        if (!next) closeDrawer();
      }}
      title="Month budget & category targets"
      description={month === undefined
        ? undefined
        : `Adjust the ${formatSheetMonth(month)} monthly budget and review category spending.`}
    >
      {month !== undefined && <CurrencyEntryGate><OverspendContent key={month} month={month} /></CurrencyEntryGate>}
    </SheetShell>
  );
}

// Mount per drawer month: subscriptions and unsaved edits cannot leak across months.
function OverspendContent({ month }: { month: string }) {
  const closeDrawer = useAppStore((s) => s.closeDrawer);
  const forest = useCategoryForest(month);
  const budget = useLiveBudgetForMonth(month);
  const dailySpend = useLiveDailySpend(month);
  const settings = useLiveSettings();
  const currency: SupportedCurrency = settings?.currencyCode ?? "USD";
  const spentCents = dailySpend === undefined
    ? null
    : Object.values(dailySpend).reduce((sum, cents) => sum + cents, 0);
  const capCents = budget?.totalBudgetCapCents ?? 0;
  const monthOver = capCents > 0 && spentCents !== null && spentCents > capCents;

  const drivers = useMemo<CategoryTreeItem[] | undefined>(() => {
    if (!forest) return undefined;
    return overTargetParents(forest.roots).sort(
      (a, b) =>
        b.totalMonthlySpentCents -
        b.totalBudgetCapCents -
        (a.totalMonthlySpentCents - a.totalBudgetCapCents) ||
        a.name.localeCompare(b.name)
    );
  }, [forest]);

  const contributors = useMemo(() => {
    if (!monthOver || !forest) return [];
    // Roots own the rolled-up spend; never count a child again here.
    return forest.roots
      .filter((item) => item.totalBudgetCapCents === 0 && item.totalMonthlySpentCents > 0)
      .sort((a, b) => b.totalMonthlySpentCents - a.totalMonthlySpentCents || a.name.localeCompare(b.name));
  }, [forest, monthOver]);

  return (
      <div
        data-testid="overspend-sheet"
        className="flex flex-col gap-stack-gap px-container-margin pb-10 pt-2"
      >
        <div className="rounded-card border border-hairline bg-card px-card-padding py-3">
          <h2 className="text-title text-text-primary">{formatSheetMonth(month)}</h2>
          <div data-testid="monthly-budget-summary" className="mt-1 text-body tabular text-text-secondary currency-sensitive" aria-live="polite">
            <p>
              {spentCents === null ? "Loading spending…" : <><Money cents={spentCents} currency={currency} precision="auto" /> spent</>}
              {capCents > 0 && <> of <Money cents={capCents} currency={currency} precision="auto" /></>}
            </p>
            {spentCents !== null && capCents > 0 && (
              <p className={monthOver ? "font-semibold text-coral" : "text-text-primary"} data-testid="monthly-budget-balance">
                {spentCents === capCents ? <span className="text-coral">At limit</span> : <>
                  <Money cents={Math.abs(spentCents - capCents)} currency={currency} precision="auto" />{" "}
                  {monthOver ? "over monthly budget" : "left in monthly budget"}
                </>}
              </p>
            )}
          </div>
          <MonthlyBudgetEditor month={month} currency={currency} settings={settings} />
          <p className="text-label text-text-secondary">The month budget is the primary ceiling. Category targets are optional and never block logging.</p>
          {monthOver && <p className="text-label text-text-secondary">The amounts below are diagnostic signals, not parts that add up to the month overage.</p>}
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
          <div className="py-3">
            <p className="text-body text-text-primary">
              {monthOver ? "The month is over budget even though no root category target is exceeded. Review uncapped spending and the allocation balance below." : "No root categories exceed their targets."}
            </p>
          </div>
        ) : (
          <>
            <h3 className="text-body font-semibold text-text-primary">Over category targets</h3>
            <ul className="flex flex-col gap-2">
              {drivers.map((item) => (
                <OverspendRow key={item.id} item={item} currency={currency} settings={settings} />
              ))}
            </ul>
          </>
        )}
        {contributors.length > 0 && (
          <section aria-labelledby="uncapped-spending-heading" data-testid="uncapped-contributors">
            <h3 id="uncapped-spending-heading" className="text-body font-semibold text-text-primary">Uncapped spending</h3>
            <p className="mb-2 text-label text-text-secondary">These amounts contribute to monthly overspend; they are not category-cap overages.</p>
            <ul className="flex flex-col gap-2">
              {contributors.map((item) => <OverspendRow key={item.id} item={item} currency={currency} settings={settings} contributor />)}
            </ul>
          </section>
        )}
        {forest && <BudgetPlanSummary roots={forest.roots} monthCapCents={capCents} currency={currency} />}
        <button type="button" onClick={closeDrawer} className="min-h-11 rounded-xl border border-hairline bg-card px-4 py-2 text-body font-medium text-text-primary">Done</button>
      </div>
  );
}
