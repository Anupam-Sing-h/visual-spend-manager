"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { Money } from "@/components/common/Money";
import { useRepository } from "@/components/providers/StorageProvider";
import { useHapticFeedback } from "@/hooks/useHapticFeedback";
import {
  useLiveHasExpenseThrough,
  useLiveSettings,
} from "@/services/storage/live";
import { useAppStore } from "@/stores/useAppStore";
import type { BudgetSuggestionClaim } from "@/services/storage/IExpenseRepository";
import type { Cents } from "@/types/models";
import {
  MAX_EDITABLE_AMOUNT_CENTS,
  BUDGET_SUGGESTION_SAMPLE_DAYS,
} from "@/utils/budgetSuggestion";
import {
  formatCents,
  parseAmountToCents,
  type SupportedCurrency,
} from "@/utils/money";
import { cn } from "@/lib/cn";

/**
 * One presentation of the once-only month-budget suggestion (issue #18).
 *
 * The component is dynamically imported inside the calendar month branch so
 * neither this card nor its repository reads enter the route's initial graph.
 * The claim itself is atomic: only the tab that wins `claimBudgetSuggestion`
 * ever renders it, and no amount or draft is written to settings.
 */

/** Survives StrictMode's setup → cleanup → setup cycle within one commit. */
let activePresenters = 0;

interface BudgetSuggestionCardProps {
  yearMonth: string;
  todayIso: string;
}

function capToDisplay(cents: Cents): string {
  const whole = Math.floor(cents / 100).toString();
  const frac = (cents % 100).toString().padStart(2, "0");
  return frac === "00" ? whole : `${whole}.${frac}`;
}

function formatTargetMonth(yearMonth: string): string {
  const year = Number(yearMonth.slice(0, 4));
  const month = Number(yearMonth.slice(5, 7));
  return new Date(year, month - 1, 1, 12, 0, 0).toLocaleString(undefined, {
    month: "long",
    year: "numeric",
  });
}

function formatSampleDate(iso: string): string {
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  return new Date(year, month - 1, day, 12, 0, 0).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function BudgetSuggestionCard({
  yearMonth,
  todayIso,
}: BudgetSuggestionCardProps) {
  const getRepository = useRepository();
  const haptics = useHapticFeedback();
  const settings = useLiveSettings();
  const hasExpense = useLiveHasExpenseThrough(todayIso);
  const activeDrawer = useAppStore((s) => s.activeDrawer);
  const setBudgetSuggestionBusy = useAppStore((s) => s.setBudgetSuggestionBusy);
  const setBudgetSuggestionCheckedKey = useAppStore(
    (s) => s.setBudgetSuggestionCheckedKey
  );
  const [offer, setOffer] = useState<BudgetSuggestionClaim | null>(null);
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visible, setVisible] = useState(
    () =>
      typeof document === "undefined" || document.visibilityState !== "hidden"
  );
  const claimAttemptKey = useRef<string | null>(null);
  const pendingRef = useRef(false);
  const claimRef = useRef<BudgetSuggestionClaim | null>(null);
  const claimingInFlightRef = useRef(false);

  const currentMonth = todayIso.slice(0, 7);

  function clearPresentation(): void {
    claimRef.current = null;
    setOffer(null);
    setEditing(false);
    setInput("");
    setError(null);
    useAppStore.getState().setBudgetSuggestionBusy(false);
  }

  useEffect(() => {
    activePresenters += 1;
    return () => {
      activePresenters -= 1;
      const claimed = claimRef.current;
      // Let a StrictMode remount claim the same commit before retiring or
      // clearing the shared busy flag.
      window.setTimeout(() => {
        if (activePresenters > 0) return;
        if (claimed) {
          void getRepository()
            .then((repository) =>
              repository.resolveBudgetSuggestion(claimed.offerId, "retired")
            )
            .catch(() => undefined)
            .finally(() => {
              if (activePresenters === 0) setBudgetSuggestionBusy(false);
            });
          return;
        }
        if (!claimingInFlightRef.current) {
          setBudgetSuggestionBusy(false);
        }
      }, 0);
    };
  }, [getRepository, setBudgetSuggestionBusy]);

  useEffect(() => {
    const update = () =>
      setVisible(
        typeof document === "undefined" || document.visibilityState !== "hidden"
      );
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  // Observation begins on the first calendar evaluation with saved spend.
  useEffect(() => {
    if (!settings || settings.budgetSuggestion !== undefined) return;
    if (hasExpense !== true) return;
    void getRepository()
      .then((repository) => repository.observeBudgetSuggestion(todayIso))
      .catch(() => undefined);
  }, [settings, hasExpense, todayIso, getRepository]);

  // Only the claimant retires on viewed-month change; other tabs keep looking.
  useEffect(() => {
    const state = settings?.budgetSuggestion;
    if (!state || state.status !== "offered") return;
    if (claimRef.current?.offerId !== state.offerId) return;
    if (state.targetMonth === currentMonth && state.targetMonth === yearMonth) return;
    void getRepository()
      .then((repository) => repository.resolveBudgetSuggestion(state.offerId, "retired"))
      .catch(() => undefined);
  }, [settings, currentMonth, yearMonth, getRepository]);

  // Another tab resolving/suppressing/clearing the offer removes this view.
  useEffect(() => {
    if (!offer || !settings) return;
    const state = settings.budgetSuggestion;
    if (!state) {
      clearPresentation();
      return;
    }
    if (state.status === "observing") return;
    if (state.status === "offered" && state.offerId === offer.offerId) return;
    clearPresentation();
  }, [settings, offer]);

  // A currency change or restore invalidates an open monetary draft.
  useEffect(() => {
    if (!offer || !settings) return;
    if (
      settings.currencyCode === offer.currencyCode &&
      settings.currencyRevision === offer.currencyRevision
    ) {
      return;
    }
    const offerId = offer.offerId;
    clearPresentation();
    void getRepository()
      .then((repository) => repository.resolveBudgetSuggestion(offerId, "retired"))
      .catch(() => undefined);
  }, [settings, offer, getRepository]);

  useEffect(() => {
    if (!settings || !settings.currencyConfirmedAt) return;
    if (yearMonth !== currentMonth) return;
    if (activeDrawer !== null || !visible) return;
    const state = settings.budgetSuggestion;
    if (state?.status !== "observing") return;

    const attemptKey = `${todayIso}:${state.startedOn}`;
    if (claimAttemptKey.current === attemptKey) {
      if (claimingInFlightRef.current) setBudgetSuggestionBusy(true);
      return;
    }
    claimAttemptKey.current = attemptKey;
    claimingInFlightRef.current = true;
    setBudgetSuggestionCheckedKey(null);
    setBudgetSuggestionBusy(true);
    void getRepository()
      .then((repository) =>
        repository.claimBudgetSuggestion({
          todayIso,
          targetMonth: currentMonth,
        })
      )
      .then((claim) => {
        claimingInFlightRef.current = false;
        if (!claim) {
          // Ineligible attempts stay silent, but a later evaluation may retry.
          claimAttemptKey.current = null;
          setBudgetSuggestionCheckedKey(attemptKey);
          setBudgetSuggestionBusy(false);
          return;
        }
        if (activePresenters === 0) {
          // Genuinely unmounted before the claim resolved: consume it rather
          // than replaying it later (the deliberate once-only tradeoff).
          void getRepository()
            .then((repository) =>
              repository.resolveBudgetSuggestion(claim.offerId, "retired")
            )
            .catch(() => undefined)
            .finally(() => {
              if (activePresenters === 0) setBudgetSuggestionBusy(false);
            });
          return;
        }
        claimRef.current = claim;
        setOffer(claim);
        setEditing(false);
        setInput(capToDisplay(claim.evidence.suggestedCents));
        setError(null);
      })
      .catch(() => {
        claimingInFlightRef.current = false;
        claimAttemptKey.current = null;
        setBudgetSuggestionCheckedKey(attemptKey);
        setBudgetSuggestionBusy(false);
      });
  }, [
    settings,
    yearMonth,
    currentMonth,
    todayIso,
    activeDrawer,
    visible,
    getRepository,
    setBudgetSuggestionBusy,
    setBudgetSuggestionCheckedKey,
  ]);

  if (
    !offer ||
    yearMonth !== currentMonth ||
    settings?.budgetSuggestion?.status !== "offered"
  ) {
    return null;
  }

  const currency = offer.currencyCode as SupportedCurrency;
  const parsed = parseAmountToCents(input);
  const invalid =
    parsed === null || parsed <= 0 || parsed > MAX_EDITABLE_AMOUNT_CENTS;
  const editedAmount = parsed;
  const belowSpent =
    editedAmount !== null &&
    editedAmount > 0 &&
    editedAmount < offer.evidence.targetMonthSpentCents;
  const overageCents = belowSpent
    ? offer.evidence.targetMonthSpentCents - editedAmount
    : 0;
  const describedBy =
    [
      belowSpent ? "budget-suggestion-overage" : null,
      error ? "budget-suggestion-error" : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined;

  async function save(amountCents: Cents): Promise<void> {
    if (!offer || pendingRef.current) return;
    pendingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const repository = await getRepository();
      const guarded = repository.withCurrencyGuard({
        currencyCode: offer.currencyCode,
        currencyRevision: offer.currencyRevision,
      });
      const result = await guarded.saveSuggestedMonthlyBudget({
        offerId: offer.offerId,
        targetMonth: offer.targetMonth,
        todayIso,
        amountCents,
        expectedEvidenceToken: offer.evidence.evidenceToken,
      });

      if (result.status === "saved") {
        haptics.commit();
        toast.success(
          `Budget set: ${formatCents(amountCents, currency)} for ${formatTargetMonth(offer.targetMonth)}`
        );
        clearPresentation();
        return;
      }
      if (result.reason === "expenses") {
        const refreshed = await repository.refreshBudgetSuggestion({
          offerId: offer.offerId,
          todayIso,
        });
        if (refreshed.status === "refreshed") {
          claimRef.current = refreshed.claim;
          setOffer(refreshed.claim);
          setError(
            "This estimate is out of date. Review the updated numbers, then save again."
          );
        } else {
          clearPresentation();
        }
        return;
      }
      if (result.reason === "month") {
        await repository
          .resolveBudgetSuggestion(offer.offerId, "retired")
          .catch(() => undefined);
      }
      clearPresentation();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not save this budget. Your amount is still here."
      );
    } finally {
      pendingRef.current = false;
      setSaving(false);
    }
  }

  async function skip(): Promise<void> {
    if (!offer || pendingRef.current) return;
    pendingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const repository = await getRepository();
      await repository.resolveBudgetSuggestion(offer.offerId, "skipped");
      clearPresentation();
    } catch {
      setError("Could not dismiss this suggestion. Try again.");
    } finally {
      pendingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <section
      data-testid="budget-suggestion-card"
      aria-labelledby="budget-suggestion-heading"
      className="rounded-card border border-hairline bg-card p-card-padding"
    >
      <h2
        id="budget-suggestion-heading"
        className="text-title font-semibold text-text-primary"
      >
        Suggested budget for {formatTargetMonth(offer.targetMonth)}
      </h2>

      <p className="mt-1 text-body text-text-secondary">
        Based on {BUDGET_SUGGESTION_SAMPLE_DAYS} days of your saved spending:{" "}
        <span className="tabular text-text-primary currency-sensitive">
          <Money
            cents={offer.evidence.sampleTotalCents}
            currency={currency}
            precision="auto"
          />
        </span>{" "}
        from {formatSampleDate(offer.evidence.sampleStart)} to{" "}
        {formatSampleDate(offer.evidence.sampleEnd)}.
      </p>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <p className="text-label uppercase text-text-secondary">
            Suggested monthly budget
          </p>
          <p
            data-testid="budget-suggestion-amount"
            className="mt-1 text-title font-bold tabular text-text-primary currency-sensitive"
          >
            <Money
              cents={offer.evidence.suggestedCents}
              currency={currency}
              precision="auto"
            />
          </p>
        </div>
      </div>

      <p className="mt-3 text-label text-text-secondary">
        We scale the {BUDGET_SUGGESTION_SAMPLE_DAYS}-day sample to the whole
        month, compare it with spending so far this month, then round up to the
        nearest whole {currency} unit.
        {offer.evidence.currentMonthAdjusted
          ? " Spending so far this month is higher than the sample, so this month determined the amount."
          : ""}
      </p>
      <p className="mt-1 text-label text-text-secondary">
        Missing expenses and unusually large purchases can change this estimate.
        This is a recorded-spending estimate, not an affordability
        recommendation.
      </p>

      {!editing ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="budget-suggestion-use"
            disabled={saving}
            onClick={() => void save(offer.evidence.suggestedCents)}
            className="min-h-11 rounded-xl bg-accent px-4 text-body font-semibold text-on-accent disabled:opacity-40"
          >
            {saving ? "Saving…" : "Use this budget"}
          </button>
          <button
            type="button"
            data-testid="budget-suggestion-edit"
            disabled={saving}
            onClick={() => {
              setInput(capToDisplay(offer.evidence.suggestedCents));
              setEditing(true);
              setError(null);
            }}
            className="min-h-11 rounded-xl border border-hairline bg-canvas px-4 text-body font-medium text-text-primary disabled:opacity-40"
          >
            Edit amount
          </button>
          <button
            type="button"
            data-testid="budget-suggestion-skip"
            disabled={saving}
            onClick={() => void skip()}
            className="min-h-11 px-3 text-body font-medium text-text-secondary disabled:opacity-40"
          >
            Skip
          </button>
        </div>
      ) : (
        <form
          className="mt-4 flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (
              parsed === null ||
              parsed <= 0 ||
              parsed > MAX_EDITABLE_AMOUNT_CENTS
            ) {
              return;
            }
            void save(parsed);
          }}
        >
          <label
            htmlFor="budget-suggestion-input"
            className="text-label font-medium text-text-secondary"
          >
            Monthly budget amount ({currency})
          </label>
          <input
            id="budget-suggestion-input"
            data-testid="budget-suggestion-input"
            inputMode="decimal"
            value={input}
            disabled={saving}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            onChange={(event) => {
              setInput(event.target.value);
              setError(null);
            }}
            className={cn(
              "min-h-11 w-full rounded-xl border border-hairline bg-canvas px-3 text-body tabular text-text-primary",
              invalid && "border-coral"
            )}
          />
          {belowSpent && (
            <p
              id="budget-suggestion-overage"
              data-testid="budget-suggestion-overage"
              className="text-label text-text-secondary"
            >
              Spending so far is{" "}
              <Money
                cents={offer.evidence.targetMonthSpentCents}
                currency={currency}
                precision="auto"
              />
              . This budget is below it, so the month will show{" "}
              <Money cents={overageCents} currency={currency} precision="auto" />{" "}
              over. You can still save it.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              data-testid="budget-suggestion-save"
              disabled={invalid || saving}
              className="min-h-11 rounded-xl bg-accent px-4 text-body font-semibold text-on-accent disabled:opacity-40"
            >
              {saving ? "Saving…" : "Save budget"}
            </button>
            <button
              type="button"
              data-testid="budget-suggestion-cancel"
              disabled={saving}
              onClick={() => {
                setInput(capToDisplay(offer.evidence.suggestedCents));
                setEditing(false);
                setError(null);
              }}
              className="min-h-11 rounded-xl border border-hairline bg-canvas px-4 text-body font-medium text-text-primary disabled:opacity-40"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && (
        <p
          id="budget-suggestion-error"
          data-testid="budget-suggestion-error"
          className="mt-2 text-label text-text-secondary"
        >
          {error}
        </p>
      )}
    </section>
  );
}
