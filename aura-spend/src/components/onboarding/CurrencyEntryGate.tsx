"use client";

import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { useRepository } from "@/components/providers/StorageProvider";
import { useLiveSettings } from "@/services/storage/live";
import type { AppSettingsRecord } from "@/types/models";

const CurrencySelectSheet = lazy(() => import("@/components/settings/CurrencySelectSheet")
  .then((module) => ({ default: module.CurrencySelectSheet })));

interface CurrencyEntryGateProps {
  children: ReactNode;
  /** Closed drawers can keep their form mounted without checking the vault. */
  active?: boolean;
}

/** Confirm the denomination before any first money-entry controls mount. */
export function CurrencyEntryGate({ children, active = true }: CurrencyEntryGateProps) {
  const getRepository = useRepository();
  const liveSettings = useLiveSettings();
  const [settings, setSettings] = useState<AppSettingsRecord | null>(null);
  const [phase, setPhase] = useState<"loading" | "confirm" | "ready">("loading");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [retry, setRetry] = useState(0);
  const contentRef = useRef<HTMLDivElement>(null);
  const focusAfterConfirmation = useRef(false);

  useEffect(() => {
    if ((phase !== "ready" && !liveSettings?.currencyConfirmedAt) || !focusAfterConfirmation.current) return;
    focusAfterConfirmation.current = false;
    contentRef.current?.querySelector<HTMLElement>(
      'input:not([type="hidden"]):not(:disabled), button:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]'
    )?.focus();
  }, [phase, liveSettings?.currencyConfirmedAt]);

  useEffect(() => {
    let cancelled = false;
    if (!active) {
      setPickerOpen(false);
      setPhase("loading");
      setError(null);
      return;
    }
    if (liveSettings?.currencyConfirmedAt) {
      setPhase("ready");
      return;
    }

    void (async () => {
      const repository = await getRepository();
      const [current, summary] = await Promise.all([
        repository.getSettings(),
        repository.getCurrencyAmountSummary(),
      ]);
      if (cancelled) return;
      setSettings(current);
      if (current.currencyConfirmedAt) {
        setPhase("ready");
        return;
      }
      // Includes tombstones and zero-valued financial rows. Seeded categories
      // without a cap are not financial history.
      const hasHistory = summary.transactionCount > 0 || summary.categoryCapCount > 0 ||
        summary.budgetCount > 0 || summary.billCount > 0;
      if (hasHistory) {
        const acknowledged = await repository.withCurrencyGuard({
          currencyCode: current.currencyCode,
          currencyRevision: current.currencyRevision,
        }).updateSettings({
          currencyConfirmedAt: new Date().toISOString(),
        });
        if (cancelled) return;
        setSettings(acknowledged);
        setPhase("ready");
      } else {
        setPhase("confirm");
      }
    })().catch(() => {
      if (!cancelled) setError("Could not check your currency. Please retry.");
    });

    return () => { cancelled = true; };
  }, [active, getRepository, retry, liveSettings?.currencyCode,
    liveSettings?.currencyRevision, liveSettings?.currencyConfirmedAt]);

  const confirm = async () => {
    if (!settings || saving) return;
    setSaving(true);
    setError(null);
    try {
      const repository = await getRepository();
      const current = await repository.getSettings();
      if (!current.currencyConfirmedAt && (
        current.currencyCode !== settings.currencyCode ||
        current.currencyRevision !== settings.currencyRevision
      )) {
        setSettings(current);
        setError("The vault currency changed. Confirm the currency shown below.");
        return;
      }
      const acknowledged = current.currencyConfirmedAt ? current : await repository.withCurrencyGuard({
        currencyCode: settings.currencyCode,
        currencyRevision: settings.currencyRevision,
      }).updateSettings({
        currencyConfirmedAt: new Date().toISOString(),
      });
      setSettings(acknowledged);
      focusAfterConfirmation.current = true;
      setPhase("ready");
    } catch {
      setError("Could not confirm your currency. Please retry.");
    } finally {
      setSaving(false);
    }
  };

  if (!active) return null;
  if (phase === "ready" || liveSettings?.currencyConfirmedAt) {
    return <div ref={contentRef} className="contents">{children}</div>;
  }

  return (
    <>
      {!pickerOpen && <section data-testid="currency-confirmation" className="space-y-4 px-container-margin py-6">
        <h2 className="text-title font-semibold text-text-primary">Choose your currency</h2>
        {phase === "loading" ? (
          <>
            {!error && <p role="status" className="text-body text-text-secondary">Checking your currency…</p>}
            {error && <button key="currency-retry" type="button" onClick={() => {
              setError(null);
              setPhase("loading");
              setRetry((value) => value + 1);
            }} className="min-h-11 text-accent font-semibold">Retry</button>}
          </>
        ) : (
          <>
            <p className="text-body text-text-secondary">Amounts you enter will use {settings!.currencyCode}.</p>
            <button key="currency-confirm" type="button" data-testid="currency-confirm" disabled={saving || pickerOpen}
              onClick={() => void confirm()}
              className="min-h-12 w-full rounded-card bg-accent px-4 font-semibold text-on-accent disabled:opacity-50">
              {saving ? "Confirming…" : `Use ${settings!.currencyCode}`}
            </button>
            <button type="button" data-testid="currency-change" disabled={saving}
              onClick={() => setPickerOpen(true)}
              className="min-h-11 w-full text-accent font-semibold disabled:opacity-50">Change currency</button>
          </>
        )}
        {error && <p role="alert" className="text-sm text-coral">{error}</p>}
      </section>}
      {settings && pickerOpen && (
        <Suspense fallback={<p role="status" className="text-body text-text-secondary">Loading currencies…</p>}>
          <CurrencySelectSheet isOpen embedded currentCurrency={settings.currencyCode}
            onClose={() => setPickerOpen(false)}
            onSelect={() => {
              // Reload the persisted code and revision together before confirmation.
              setPhase("loading");
              setError(null);
              setRetry((value) => value + 1);
            }} />
        </Suspense>
      )}
    </>
  );
}
