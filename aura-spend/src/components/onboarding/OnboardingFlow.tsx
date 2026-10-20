"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { NumpadKeypad } from "@/components/drawers/NumpadKeypad";
import { SheetShell } from "@/components/drawers/SheetShell";
import { Money } from "@/components/common/Money";
import { parseAmountToCents } from "@/utils/money";
import { ACCENTS, THEMES, THEME_LABELS } from "@/lib/theme-config";
import { THEME_SWATCHES } from "@/lib/theme-swatches";
import { useThemeStore } from "@/stores/useThemeStore";
import { useRepository } from "@/components/providers/StorageProvider";
import { useCurrencyDraftRepository } from "@/hooks/useCurrencyDraftRepository";
import { useAppStore } from "@/stores/useAppStore";
import { CategoryIconBadge } from "@/components/categories/CategoryIconBadge";
import {
  useLiveAllTransactions,
  useLiveCategories,
  useLiveSettings,
} from "@/services/storage/live";
import { currentIsoDate } from "@/hooks/useCalendarMatrix";
import { cn } from "@/lib/cn";
import type { AccentColor, ThemeMode } from "@/types/models";

const STEPS = ["Monthly budget", "Theme", "First expense"] as const;

/** Curated icon shortlist for the inline create-your-own form. */
const CREATE_ICONS = [
  "utensils",
  "car",
  "shopping-bag",
  "receipt",
  "heart",
  "gift",
] as const;

/**
 * First-run onboarding (PREMIUM_UX_ROADMAP P1-08 · F9 · D7): three
 * skippable steps. (1) Monthly budget on the existing keypad — this
 * calibrates the heatmap, so the first logged expense lights up a tinted
 * cell. (2) Theme + accent with live previews (the app repaints behind the
 * sheet as you tap). (3) "Log your first expense" opens Quick-Log.
 */

/* ------------------------------------------------------------------ */
/* Step 1 — monthly budget                                             */
/* ------------------------------------------------------------------ */

function BudgetStep({ onNext }: { onNext: () => void }) {
  const settings = useLiveSettings();
  const currency = settings?.currencyCode ?? "INR";
  const [display, setDisplay] = useState("0");
  const getRepository = useCurrencyDraftRepository(true, settings, () => setDisplay("0"));
  const [saving, setSaving] = useState(false);
  const cents = parseAmountToCents(display);
  const valid = cents !== null && cents > 0;

  async function save() {
    if (!valid || saving) return;
    setSaving(true);
    try {
      const repository = await getRepository();
      await repository.setMonthlyBudget({
        monthYear: currentIsoDate().slice(0, 7),
        totalBudgetCapCents: cents as number,
      });
      onNext();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not save the monthly budget.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div data-testid="onboarding-step-budget">
      <h2 className="text-title text-text-primary">Set a monthly budget</h2>
      <p className="mt-1 text-body text-text-secondary">
        This calibrates your heatmap — your first expense will light up the
        calendar.
      </p>
      <p
        data-testid="onboarding-budget-preview"
        className="mt-stack-gap text-center text-currency text-text-primary"
      >
        {valid ? (
          <Money cents={cents} currency={currency} precision="exact" />
        ) : (
          "₹0.00"
        )}
      </p>
      <div className="mt-stack-gap">
        <NumpadKeypad display={display} onDisplayChange={setDisplay} />
      </div>
      <button
        type="button"
        data-testid="onboarding-budget-save"
        onClick={() => void save()}
        disabled={!valid || saving}
        className="mt-stack-gap flex min-h-12 w-full items-center justify-center rounded-xl bg-accent px-4 text-body font-semibold text-on-accent shadow-md transition-all active:scale-(--press-scale) disabled:opacity-40"
      >
        Continue
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 2 — theme + accent                                             */
/* ------------------------------------------------------------------ */

function ThemeStep({ onNext }: { onNext: () => void }) {
  const theme = useThemeStore((s) => s.theme);
  const accent = useThemeStore((s) => s.accentColor);
  const setTheme = useThemeStore((s) => s.setTheme);
  const setAccent = useThemeStore((s) => s.setAccentColor);

  function pickTheme(next: ThemeMode) {
    setTheme(next);
  }

  function pickAccent(next: AccentColor) {
    setAccent(next);
  }

  return (
    <div data-testid="onboarding-step-theme">
      <h2 className="text-title text-text-primary">Make it yours</h2>
      <p className="mt-1 text-body text-text-secondary">
        The app previews live behind this sheet as you tap.
      </p>

      <div className="mt-stack-gap grid grid-cols-2 gap-2" role="group" aria-label="Theme">
        {(THEMES as readonly ThemeMode[]).map((id) => {
          const swatch = THEME_SWATCHES[id];
          const selected = theme === id;
          return (
            <button
              key={id}
              type="button"
              data-testid={`onboarding-theme-${id}`}
              aria-pressed={selected}
              onClick={() => pickTheme(id)}
              className={cn(
                "flex min-h-11 items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors",
                selected
                  ? "border-accent bg-accent/10"
                  : "border-hairline bg-card"
              )}
            >
              <span
                aria-hidden="true"
                className="flex h-7 w-7 shrink-0 overflow-hidden rounded-full border border-hairline"
              >
                <span className="h-full w-1/2" style={{ backgroundColor: swatch.canvas }} />
                <span className="h-full w-1/2" style={{ backgroundColor: swatch.card }} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-body font-medium text-text-primary">
                  {THEME_LABELS[id]}
                </span>
                <span className="block text-[11px] text-text-secondary">
                  {swatch.accent[accent].fill}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-stack-gap flex items-center justify-center gap-3" role="group" aria-label="Accent">
        {ACCENTS.map((id) => {
          const fill = THEME_SWATCHES[theme].accent[id].fill;
          const selected = accent === id;
          return (
            <button
              key={id}
              type="button"
              data-testid={`onboarding-accent-${id}`}
              aria-label={`${id} accent`}
              aria-pressed={selected}
              onClick={() => pickAccent(id)}
              style={{ backgroundColor: fill }}
              className={cn(
                "h-11 w-11 rounded-full transition-transform",
                selected && "ring-2 ring-offset-2 ring-accent"
              )}
            />
          );
        })}
      </div>

      <p className="mt-stack-gap text-center text-body text-text-secondary">
        Stays on this device. No account. No tracking.
      </p>
      <button
        type="button"
        data-testid="onboarding-theme-next"
        onClick={onNext}
        className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-accent px-4 text-body font-semibold text-on-accent shadow-md transition-all active:scale-(--press-scale)"
      >
        Continue
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 3 — first expense                                              */
/* ------------------------------------------------------------------ */

function ExpenseStep({ onDone }: { onDone: () => void }) {
  const getRepository = useRepository();
  const openQuickLog = useAppStore((s) => s.openQuickLog);
  const categories = useLiveCategories();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<string>("tag");
  const [saving, setSaving] = useState(false);

  const roots = (categories ?? []).filter(
    (c) => c.parentId === null && c.systemKey === undefined
  );
  const trimmed = name.trim();
  const canCreate = trimmed.length > 0 && !saving;

  async function createAndSelect() {
    if (!canCreate) return;
    setSaving(true);
    try {
      const repository = await getRepository();
      const created = await repository.addCategoryNode({
        name: trimmed.slice(0, 40),
        icon,
        colorHex: "#8E8E93",
        parentId: null,
        orderIndex: roots.length,
      });
      setName("");
      setCreating(false);
      setSelectedId(created.id);
    } finally {
      setSaving(false);
    }
  }

  function startLogging() {
    if (selectedId === null) return;
    onDone();
    openQuickLog(undefined, selectedId);
  }

  return (
    <div data-testid="onboarding-step-expense">
      <h2 className="text-title text-text-primary">Pick a category</h2>
      <p className="mt-1 text-body text-text-secondary">
        Your first expense lands here — two taps and it is on today with an
        Undo.
      </p>

      {roots.length > 0 && (
        <div
          className="mt-stack-gap grid grid-cols-2 gap-2"
          role="group"
          aria-label="Starter categories"
        >
          {roots.slice(0, 6).map((cat) => {
            const selected = selectedId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                data-testid={`onboarding-pick-${cat.id}`}
                aria-pressed={selected}
                onClick={() => {
                  setCreating(false);
                  setSelectedId(selected ? null : cat.id);
                }}
                className={cn(
                  "flex min-h-11 items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors",
                  selected
                    ? "border-accent bg-accent/10"
                    : "border-hairline bg-card"
                )}
              >
                <CategoryIconBadge
                  icon={cat.icon}
                  colorHex={cat.colorHex}
                  size={30}
                />
                <span className="truncate text-body font-medium text-text-primary">
                  {cat.name}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {!creating ? (
        <button
          type="button"
          data-testid="onboarding-create-toggle"
          onClick={() => {
            setSelectedId(null);
            setCreating(true);
          }}
          className="mt-3 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-hairline text-body font-medium text-accent"
        >
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          {roots.length > 0 ? "Create your own instead" : "Create your first category"}
        </button>
      ) : (
        <div data-testid="onboarding-create-form" className="mt-3 rounded-xl border border-hairline bg-card p-3">
          <label
            htmlFor="onboarding-category-name"
            className="text-label uppercase text-text-secondary"
          >
            Category name
          </label>
          <input
            id="onboarding-category-name"
            data-testid="onboarding-category-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Coffee runs"
            maxLength={40}
            className="mt-1 w-full rounded-xl border border-hairline bg-canvas px-3 py-2.5 text-body text-text-primary outline-none focus:border-accent"
          />
          <div
            className="mt-2 flex flex-wrap gap-2"
            role="group"
            aria-label="Icon"
          >
            {CREATE_ICONS.map((id) => (
              <button
                key={id}
                type="button"
                data-testid={`onboarding-icon-${id}`}
                aria-label={`${id} icon`}
                aria-pressed={icon === id}
                onClick={() => setIcon(id)}
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-full border transition-colors",
                  icon === id
                    ? "border-accent bg-accent/10"
                    : "border-hairline"
                )}
              >
                <CategoryIconBadge icon={id} colorHex="#8E8E93" size={26} />
              </button>
            ))}
          </div>
          <p className="mt-2 text-[12px] text-text-secondary">
            Starts grey — recolor it anytime in Categories.
          </p>
          <button
            type="button"
            data-testid="onboarding-category-save"
            onClick={() => void createAndSelect()}
            disabled={!canCreate}
            className="mt-2 flex min-h-11 w-full items-center justify-center rounded-xl bg-accent px-4 text-body font-semibold text-on-accent shadow-md transition-all active:scale-(--press-scale) disabled:opacity-40"
          >
            Create category
          </button>
        </div>
      )}

      <button
        type="button"
        data-testid="onboarding-log-first"
        onClick={startLogging}
        disabled={selectedId === null}
        className="mt-stack-gap flex min-h-12 w-full items-center justify-center rounded-xl bg-accent px-4 text-body font-semibold text-on-accent shadow-md transition-all active:scale-(--press-scale) disabled:opacity-40"
      >
        Log your first expense
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Flow shell                                                          */
/* ------------------------------------------------------------------ */

export function OnboardingFlow({ onComplete }: { onComplete: () => void }) {
  const [step, setStep] = useState(0);

  return (
    <SheetShell open onOpenChange={() => onComplete()} title="Welcome to AuraSpend">
      <div data-testid="onboarding-flow" className="px-container-margin pb-8 pt-2">
        <div className="mb-stack-gap flex items-center justify-between">
          <div
            className="flex gap-1.5"
            role="progressbar"
            aria-label={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}
            aria-valuenow={step + 1}
            aria-valuemin={1}
            aria-valuemax={STEPS.length}
          >
            {STEPS.map((label, i) => (
              <span
                key={label}
                className={cn(
                  "h-1.5 w-8 rounded-full",
                  i <= step ? "bg-accent" : "bg-hairline"
                )}
              />
            ))}
          </div>
          <button
            type="button"
            data-testid="onboarding-skip"
            onClick={onComplete}
            className="flex min-h-11 items-center px-2 text-body text-text-secondary"
          >
            Skip
          </button>
        </div>

        {step === 0 && (
          <BudgetStep onNext={() => setStep(1)} />
        )}
        {step === 1 && (
          <ThemeStep onNext={() => setStep(2)} />
        )}
        {step === 2 && <ExpenseStep onDone={onComplete} />}

        {step > 0 && (
          <button
            type="button"
            data-testid="onboarding-back"
            onClick={() => setStep(step - 1)}
            className="mt-3 flex min-h-11 w-full items-center justify-center text-body text-text-secondary"
          >
            Back
          </button>
        )}
      </div>
    </SheetShell>
  );
}

/* ------------------------------------------------------------------ */
/* Gate: fresh vaults only, lazy-loaded so the calendar chunk is idle  */
/* ------------------------------------------------------------------ */

export function OnboardingHost() {
  const transactions = useLiveAllTransactions();
  const activeMonth = useAppStore((s) => s.activeMonth);
  const getRepository = useRepository();
  const showOverride = useAppStore((s) => s.showOnboarding);
  const closeOverride = useAppStore((s) => s.closeOnboarding);
  const [settings, setSettings] = useState<
    { onboardingCompletedAt?: string } | null | undefined
  >(undefined);
  // NOTE: useLiveBudgetForMonth yields undefined for "no budget", which is
  // indistinguishable from still-loading — so the gate reads the row
  // directly (null = none) instead.
  const [budget, setBudget] = useState<{ found: boolean } | undefined>(undefined);
  const [dismissed, setDismissed] = useState(false);

  // Seed-on-read: getSettings creates the singleton row on fresh vaults,
  // so the gate always resolves (nothing else is guaranteed to have seeded
  // it this early in boot). Failures resolve to null = show nothing.
  useEffect(() => {
    let live = true;
    getRepository()
      .then((repository) => repository.getSettings())
      .then((row) => {
        if (live) setSettings(row);
      })
      .catch(() => {
        if (live) setSettings(null);
      });
    return () => {
      live = false;
    };
  }, [getRepository]);

  useEffect(() => {
    if (activeMonth === null) return;
    let live = true;
    getRepository()
      .then((repository) => repository.getBudgetForMonth(activeMonth))
      .then((row) => {
        if (live) setBudget({ found: row !== null && row !== undefined });
      })
      .catch(() => {
        if (live) setBudget({ found: true });
      });
    return () => {
      live = false;
    };
  }, [activeMonth, getRepository]);

  async function complete() {
    try {
      const repository = await getRepository();
      await repository.updateSettings({
        onboardingCompletedAt: new Date().toISOString(),
      });
    } finally {
      closeOverride();
      setDismissed(true);
    }
  }

  // On-demand reopen (P1-09 budget nudge) bypasses the fresh-vault gate.
  if (showOverride) {
    return <OnboardingFlow onComplete={() => void complete()} />;
  }

  if (dismissed) return null;
  // Live seam still resolving — render nothing (no flash, no skeleton).
  // A null settings row (storage failure) also renders nothing.
  if (
    settings == null ||
    transactions === undefined ||
    budget === undefined ||
    activeMonth === null
  ) {
    return null;
  }
  // Returning users (flag set, or any history at all) never see this.
  if (
    settings.onboardingCompletedAt != null ||
    transactions.length > 0 ||
    budget.found
  ) {
    return null;
  }

  return <OnboardingFlow onComplete={() => void complete()} />;
}
