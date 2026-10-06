"use client";

import { useEffect } from "react";
import { X, Check } from "lucide-react";
import type { SupportedCurrency } from "@/utils/money";
import { useRepository } from "@/components/providers/StorageProvider";

interface CurrencySelectSheetProps {
  isOpen: boolean;
  currentCurrency: SupportedCurrency;
  onClose: () => void;
  onSelect: (currency: SupportedCurrency) => void;
}

const CURRENCIES: Array<{
  code: SupportedCurrency;
  symbol: string;
  name: string;
  localeHint?: string;
}> = [
  { code: "USD", symbol: "$", name: "US Dollar" },
  { code: "EUR", symbol: "€", name: "Euro" },
  { code: "GBP", symbol: "£", name: "British Pound" },
  { code: "INR", symbol: "₹", name: "Indian Rupee" },
];

export function CurrencySelectSheet({
  isOpen,
  currentCurrency,
  onClose,
  onSelect,
}: CurrencySelectSheetProps) {
  const getRepository = useRepository();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSelect = async (code: SupportedCurrency) => {
    onSelect(code);
    try {
      const repo = await getRepository();
      await repo.updateSettings({ currencyCode: code });
    } catch {
      // Degrades silently
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="currency-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-hero sm:rounded-hero border border-hairline bg-card p-6 shadow-2xl animate-in slide-in-from-bottom-5 duration-200"
      >
        <div className="flex items-center justify-between mb-4">
          <h2
            id="currency-sheet-title"
            className="text-title font-semibold text-text-primary"
          >
            Select Default Currency
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close currency picker"
            className="p-1 rounded-full text-text-secondary hover:text-text-primary"
          >
            <X size={20} />
          </button>
        </div>

        <p className="text-body text-text-secondary text-sm mb-4">
          Changing currency updates display symbols across the entire application without performing numeric conversion (PRD FR-SET-03).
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
                className="w-full flex items-center justify-between p-4 text-left hover:bg-hairline/50 transition-colors"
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
      </div>
    </div>
  );
}
