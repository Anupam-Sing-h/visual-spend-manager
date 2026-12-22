"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, Check, X } from "lucide-react";
import {
  formatCents,
  parseCurrencyRate,
  type SupportedCurrency,
} from "@/utils/money";
import type { CurrencyConversionPreview } from "@/services/storage/IExpenseRepository";
import { useRepository } from "@/components/providers/StorageProvider";
import { NoticeHost } from "@/components/providers/NoticeHost";
import { useLiveSettings } from "@/services/storage/live";

interface CurrencySelectSheetProps {
  isOpen: boolean;
  currentCurrency: SupportedCurrency;
  onClose: () => void;
  onSelect: (currency: SupportedCurrency) => void;
  /** Render within an existing sheet instead of opening another modal layer. */
  embedded?: boolean;
}

const CURRENCIES: Array<{
  code: SupportedCurrency;
  symbol: string;
  name: string;
  localeHint?: string;
}> = [
  { code: "USD", symbol: "$", name: "US Dollar" },
  { code: "EUR", symbol: "\u20AC", name: "Euro" },
  { code: "GBP", symbol: "\u00A3", name: "British Pound" },
  { code: "INR", symbol: "\u20B9", name: "Indian Rupee" },
];

/** Illustrative, direction-correct examples - never a live FX claim. */
function ratePlaceholder(from: SupportedCurrency, to: SupportedCurrency): string {
  if (from === "INR") {
    if (to === "USD") return "e.g. 0.012";
    if (to === "EUR") return "e.g. 0.011";
    if (to === "GBP") return "e.g. 0.0095";
  }
  if (to === "INR") {
    if (from === "USD") return "e.g. 83.25";
    if (from === "EUR") return "e.g. 90.50";
    if (from === "GBP") return "e.g. 105.00";
  }
  if (from === "USD" && to === "EUR") return "e.g. 0.92";
  if (from === "USD" && to === "GBP") return "e.g. 0.79";
  if (from === "EUR" && to === "USD") return "e.g. 1.09";
  if (from === "EUR" && to === "GBP") return "e.g. 0.86";
  if (from === "GBP" && to === "USD") return "e.g. 1.27";
  if (from === "GBP" && to === "EUR") return "e.g. 1.17";
  return "e.g. 1.25";
}

type Step = "select" | "rate";

interface PreviewRow {
  key: string;
  label: string;
  count: number;
  beforeCents: number;
  afterCents: number;
}

function describeError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "The currency change could not be saved. Nothing was changed.";
}

export function CurrencySelectSheet({
  isOpen,
  currentCurrency,
  onClose,
  onSelect,
  embedded = false,
}: CurrencySelectSheetProps) {
  const getRepository = useRepository();
  const settings = useLiveSettings();

  const [step, setStep] = useState<Step>("select");
  const [target, setTarget] = useState<SupportedCurrency | null>(null);
  const [rateText, setRateText] = useState("");
  const [preview, setPreview] = useState<CurrencyConversionPreview | null>(null);
  const [checking, setChecking] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [converting, setConverting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewRevision, setPreviewRevision] = useState(0);
  const sourceCurrency = useRef(currentCurrency);
  const embeddedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen && embedded) embeddedRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [isOpen, embedded]);

  useEffect(() => {
    if (sourceCurrency.current === currentCurrency) return;
    sourceCurrency.current = currentCurrency;
    if (!isOpen || converting) return;
    setStep("select");
    setTarget(null);
    setRateText("");
    setPreview(null);
    setError("The vault currency changed. Choose a currency and enter its rate again.");
  }, [currentCurrency, isOpen, converting]);

  useEffect(() => {
    if (isOpen) return;
    setStep("select");
    setTarget(null);
    setRateText("");
    setPreview(null);
    setChecking(false);
    setPreviewing(false);
    setConverting(false);
    setError(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || embedded) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !converting && !checking) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, converting, checking, embedded]);

  useEffect(() => {
    if (!isOpen || step !== "rate" || !target) return;
    const rate = parseCurrencyRate(rateText);
    if (!rate) {
      setPreview(null);
      setPreviewing(false);
      return;
    }

    setPreview(null);
    setPreviewing(true);
    let cancelled = false;
    const timer = setTimeout(() => {
      void getRepository()
        .then((repo) =>
          repo.previewCurrencyConversion({
            from: currentCurrency,
            to: target,
            rate,
          })
        )
        .then((next) => {
          if (cancelled) return;
          setPreview(next);
          setError(null);
        })
        .catch((cause: unknown) => {
          if (cancelled) return;
          setPreview(null);
          setError(describeError(cause));
        })
        .finally(() => {
          if (!cancelled) setPreviewing(false);
        });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, step, target, rateText, currentCurrency, getRepository, previewRevision]);

  if (!isOpen) return null;

  const activeTarget = target ?? currentCurrency;
  const parsedRate = parseCurrencyRate(rateText);
  const previewMatchesTarget =
    preview !== null &&
    target !== null &&
    parsedRate !== null &&
    preview.from === currentCurrency &&
    preview.to === target &&
    preview.rate === parsedRate.text;

  const resetRateStep = () => {
    setStep("select");
    setTarget(null);
    setRateText("");
    setPreview(null);
    setPreviewing(false);
    setError(null);
  };

  const handleSelect = async (code: SupportedCurrency) => {
    if (code === currentCurrency) {
      onClose();
      return;
    }
    if (checking || converting) return;

    setTarget(code);
    setStep("rate");
    setRateText("");
    setPreview(null);
    setError(null);
    setChecking(true);

    try {
      const repo = await getRepository();
      // The picker can be interactive before its live subscription delivers.
      const openingSettings = settings ?? await repo.getSettings();
      const switched = await repo.switchEmptyVaultCurrency({
        currencyCode: currentCurrency,
        currencyRevision: openingSettings.currencyRevision,
      }, code);
      if (switched) {
        onSelect(code);
        onClose();
      }
    } catch (cause: unknown) {
      resetRateStep();
      setError(describeError(cause));
    } finally {
      setChecking(false);
    }
  };

  const handleConfirm = async () => {
    if (!target || converting) return;
    const rate = parseCurrencyRate(rateText);
    if (!rate || !preview) return;
    if (preview.from !== currentCurrency || preview.to !== target || preview.rate !== rate.text) return;

    setConverting(true);
    setError(null);
    try {
      const repo = await getRepository();
      await repo.convertVaultCurrency({
        from: currentCurrency,
        to: target,
        rate,
        expectedSnapshot: preview.snapshot,
      });
      onSelect(target);
      onClose();
    } catch (cause: unknown) {
      setPreview(null);
      setError(describeError(cause));
    } finally {
      setConverting(false);
    }
  };

  const previewRows: PreviewRow[] = [];
  if (preview) {
    previewRows.push({
      key: "live",
      label: "Live transactions",
      count: preview.liveTransactions.count,
      beforeCents: preview.liveTransactions.beforeCents,
      afterCents: preview.liveTransactions.afterCents,
    });
    if (preview.allTransactions.count > preview.liveTransactions.count) {
      previewRows.push({
        key: "tombstones",
        label: "Deleted transactions (sync history)",
        count: preview.allTransactions.count - preview.liveTransactions.count,
        beforeCents:
          preview.allTransactions.beforeCents - preview.liveTransactions.beforeCents,
        afterCents:
          preview.allTransactions.afterCents - preview.liveTransactions.afterCents,
      });
    }
    if (preview.categoryCaps.count > 0) {
      previewRows.push({
        key: "caps",
        label: "Category caps",
        count: preview.categoryCaps.count,
        beforeCents: preview.categoryCaps.beforeCents,
        afterCents: preview.categoryCaps.afterCents,
      });
    }
    if (preview.budgets.count > 0) {
      previewRows.push({
        key: "budgets",
        label: "Monthly and daily budget caps",
        count: preview.budgets.count,
        beforeCents: preview.budgets.beforeCents,
        afterCents: preview.budgets.afterCents,
      });
    }
    if (preview.bills.count > 0) {
      previewRows.push({
        key: "bills",
        label: "Recurring bills",
        count: preview.bills.count,
        beforeCents: preview.bills.beforeCents,
        afterCents: preview.bills.afterCents,
      });
    }
  }

  return (
    <div
      ref={embeddedRef}
      role={embedded ? undefined : "dialog"}
      aria-modal={embedded ? undefined : true}
      aria-labelledby="currency-sheet-title"
      data-testid={embedded ? "currency-picker-embedded" : undefined}
      data-escape-contained={embedded ? "true" : undefined}
      onKeyDownCapture={embedded ? (event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        if (!converting && !checking) onClose();
      } : undefined}
      onClick={(event) => {
        if (!embedded && event.target === event.currentTarget && !converting && !checking) onClose();
      }}
      className={embedded ? "w-full" : "fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className={embedded ? "w-full px-container-margin py-6" : "w-full max-h-[90dvh] overflow-y-auto overscroll-contain sm:max-w-md rounded-t-hero sm:rounded-hero border border-hairline bg-card p-6 shadow-2xl animate-in slide-in-from-bottom-5 duration-200"}
      >
        {!embedded && <NoticeHost scope="overlay" className="mb-4" />}
        <div className="flex items-center justify-between mb-4">
          <h2
            id="currency-sheet-title"
            className="text-title font-semibold text-text-primary"
          >
            {step === "select"
              ? embedded ? "Choose your currency" : "Select Default Currency"
              : `Convert to ${activeTarget}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={converting || checking}
            aria-label="Close currency picker"
            className="p-1 rounded-full text-text-secondary hover:text-text-primary disabled:opacity-40"
          >
            <X size={20} />
          </button>
        </div>

        {step === "select" ? (
          <div>
            <p className="text-body text-text-secondary text-sm mb-4">
              {embedded ? "Choose the currency you use day to day." :
                "Choosing another currency re-denominates the whole vault once, at a rate you enter and confirm. Symbols never change silently."}
            </p>

            <div className="divide-y divide-hairline rounded-card border border-hairline bg-canvas overflow-hidden">
              {CURRENCIES.map((curr) => {
                const isSelected = curr.code === currentCurrency;
                return (
                  <button
                    key={curr.code}
                    type="button"
                    data-testid={`currency-option-${curr.code}`}
                    onClick={() => handleSelect(curr.code)}
                    disabled={checking}
                    className="w-full flex items-center justify-between p-4 text-left hover:bg-hairline/50 transition-colors disabled:opacity-50"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-full bg-accent/10 text-accent font-semibold flex items-center justify-center text-sm tabular">
                        {curr.symbol}
                      </span>
                      <div>
                        <span className="block text-body font-medium text-text-primary">
                          {curr.name} ({curr.code})
                        </span>
                      </div>
                    </div>
                    {isSelected ? (
                      <div
                        data-testid={`currency-check-${curr.code}`}
                        className="w-5 h-5 rounded-full bg-accent text-on-accent flex items-center justify-center"
                      >
                        <Check size={12} strokeWidth={3} />
                      </div>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {checking ? (
              <p className="mt-3 text-sm text-text-secondary" role="status">
                Checking the vault...
              </p>
            ) : null}
            {error ? (
              <p
                role="alert"
                className="mt-3 rounded-card border border-coral/30 bg-coral/5 p-3 text-sm text-coral"
              >
                {error}
              </p>
            ) : null}
          </div>
        ) : (
          <div data-testid="currency-rate-step" className="space-y-4">
            <button
              type="button"
              onClick={resetRateStep}
              disabled={converting || checking}
              data-testid="currency-rate-back"
              className="inline-flex items-center gap-1.5 min-h-11 text-sm font-medium text-text-secondary hover:text-text-primary disabled:opacity-40"
            >
              <ArrowLeft size={16} />
              Back
            </button>

            {checking ? (
              <p className="text-sm text-text-secondary" role="status">
                Reading the vault...
              </p>
            ) : (
              <>
                <label className="block">
                  <span className="block text-label uppercase tracking-wider text-text-secondary font-semibold">
                    1 {currentCurrency} equals
                  </span>
                  <span className="mt-2 flex items-center gap-3">
                    <input
                      data-testid="currency-rate-input"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={rateText}
                      disabled={converting}
                      onChange={(event) => setRateText(event.target.value)}
                      aria-label={`Rate: 1 ${currentCurrency} in ${activeTarget}`}
                      placeholder={ratePlaceholder(currentCurrency, activeTarget)}
                      className="w-full min-h-11 rounded-card border border-hairline bg-canvas px-3 text-body text-text-primary tabular focus:border-accent focus:outline-none disabled:opacity-50"
                    />
                    <span className="text-body font-semibold text-text-primary">
                      {activeTarget}
                    </span>
                  </span>
                </label>

                {rateText.length > 0 && !parsedRate ? (
                  <p className="text-sm text-coral">
                    Enter a positive rate with up to 6 decimals (for example
                    83.25).
                  </p>
                ) : null}

                {previewing ? (
                  <p className="text-sm text-text-secondary" role="status">
                    Building preview...
                  </p>
                ) : null}

                {preview ? (
                  <div
                    data-testid="currency-conversion-preview"
                    aria-live="polite"
                    className="rounded-card border border-hairline bg-canvas p-4 space-y-3"
                  >
                    <h3 className="text-label uppercase tracking-wider text-text-secondary font-semibold">
                      Before / After
                    </h3>
                    {previewRows.map((row) => (
                      <div
                        key={row.key}
                        className="flex items-start justify-between gap-3 text-sm"
                      >
                        <div>
                          <span className="block text-text-primary">
                            {row.label}
                          </span>
                          <span className="block text-[12px] text-text-secondary">
                            {row.count} {row.count === 1 ? "row" : "rows"}
                          </span>
                        </div>
                        <span className="tabular text-right currency-sensitive">
                          <span className="block text-text-secondary">
                            {formatCents(row.beforeCents, currentCurrency)}
                          </span>
                          <span className="block font-semibold text-text-primary">
                            {formatCents(row.afterCents, activeTarget)}
                          </span>
                        </span>
                      </div>
                    ))}
                    <div className="border-t border-hairline pt-3 flex items-start justify-between gap-3 text-sm">
                      <div>
                        <span className="block text-text-primary">
                          All stored values
                        </span>
                        <span className="block text-[12px] text-text-secondary">
                          includes deleted rows and caps
                        </span>
                      </div>
                      <span className="tabular text-right currency-sensitive">
                        <span className="block text-text-secondary">
                          {formatCents(preview.totalBeforeCents, currentCurrency)}
                        </span>
                        <span className="block font-semibold text-text-primary">
                          {formatCents(preview.totalAfterCents, activeTarget)}
                        </span>
                      </span>
                    </div>
                    {preview.zeroedCount > 0 ? (
                      <p className="flex items-start gap-2 text-[12px] text-coral">
                        <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                        {preview.zeroedCount}{" "}
                        {preview.zeroedCount === 1
                          ? "stored value rounds"
                          : "stored values round"}{" "}
                        to zero at this rate.
                      </p>
                    ) : null}
                    <p className="text-[12px] text-text-secondary">
                      This rewrites stored amounts once at 1 {currentCurrency} ={" "}
                      {preview.rate} {activeTarget}. It cannot be undone without
                      a backup.
                    </p>
                  </div>
                ) : null}

                {error ? (
                  <p
                    role="alert"
                    className="rounded-card border border-coral/30 bg-coral/5 p-3 text-sm text-coral"
                  >
                    {error}
                  </p>
                ) : null}

                {!preview && !previewing && parsedRate ? (
                  <button
                    type="button"
                    onClick={() => setPreviewRevision((value) => value + 1)}
                    className="min-h-11 text-sm font-semibold text-accent"
                  >
                    Refresh preview
                  </button>
                ) : null}

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={resetRateStep}
                    disabled={converting}
                    data-testid="currency-convert-cancel"
                    className="min-h-11 rounded-card border border-hairline text-body font-medium text-text-primary hover:bg-hairline/50 disabled:opacity-40"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirm}
                    disabled={!previewMatchesTarget || previewing || converting}
                    data-testid="currency-convert-confirm"
                    className="min-h-11 rounded-card bg-accent text-on-accent text-body font-semibold disabled:opacity-40"
                  >
                    {converting ? "Converting..." : `Convert to ${activeTarget}`}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
