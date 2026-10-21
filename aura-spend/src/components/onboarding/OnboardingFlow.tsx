"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useRepository } from "@/components/providers/StorageProvider";
import { useLiveAllTransactions, useLiveSettings } from "@/services/storage/live";
import { useAppStore } from "@/stores/useAppStore";

export function OnboardingHost() {
  const getRepository = useRepository();
  const settings = useLiveSettings();
  const transactions = useLiveAllTransactions();
  const openQuickLog = useAppStore((s) => s.openQuickLog);
  const [eligible, setEligible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dismissing, setDismissing] = useState(false);

  useEffect(() => {
    let live = true;
    void getRepository().then(async (repository) => {
      const [row, history] = await Promise.all([
        repository.getSettings(), repository.getCurrencyAmountSummary(),
      ]);
      const returning = history.transactionCount > 0 || history.budgetCount > 0 ||
        history.categoryCapCount > 0 || history.billCount > 0;
      if (returning && !row.onboardingCompletedAt) {
        await repository.updateSettings({ onboardingCompletedAt: new Date().toISOString() });
      }
      if (live) setEligible(!returning && !row.onboardingCompletedAt);
    }).catch(() => {
      if (live) setEligible(false);
    });
    return () => { live = false; };
  }, [getRepository]);

  async function dismiss() {
    setDismissing(true);
    setError(null);
    try {
      const repository = await getRepository();
      await repository.updateSettings({ onboardingCompletedAt: new Date().toISOString() });
      setEligible(false);
    } catch {
      setError("Could not dismiss this invitation. Try again.");
    } finally {
      setDismissing(false);
    }
  }

  if (!eligible || settings === undefined || settings.onboardingCompletedAt ||
    transactions === undefined || transactions.length > 0) return null;

  return (
    <section data-testid="onboarding-flow" aria-label="Welcome to AuraSpend"
      className="relative rounded-card border border-hairline bg-card p-card-padding">
      <button type="button" aria-label="Dismiss welcome" data-testid="onboarding-skip"
        disabled={dismissing} onClick={() => void dismiss()}
        className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-xl text-text-secondary focus-visible:outline-2 focus-visible:outline-accent">
        <X size={18} aria-hidden="true" />
      </button>
      <h2 className="pr-9 text-title text-text-primary">Your spending, day by day.</h2>
      <p className="mt-1 max-w-sm text-body text-text-secondary">
        Add an expense and see it on your calendar. No budget needed.
      </p>
      <button type="button" data-testid="onboarding-log-first" onClick={() => openQuickLog()}
        className="mt-4 inline-flex min-h-12 items-center justify-center rounded-xl bg-accent px-5 text-body font-semibold text-on-accent">
        Add your first expense
      </button>
      {error && <p role="alert" className="mt-2 text-body text-text-secondary">{error}</p>}
    </section>
  );
}
