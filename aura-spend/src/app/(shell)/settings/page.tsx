"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Palette,
  Eye,
  Shield,
  Vibrate,
  Volume2,
  CircleDollarSign,
  Download,
  Database,
  ChevronRight,
  HardDrive,
  Info,
  Trash2,
  Lock,
  ShieldAlert,
} from "lucide-react";
import { useLiveSettings, useLiveAllTransactions, useLiveCategories } from "@/services/storage/live";
import { useRepository } from "@/components/providers/StorageProvider";
import { useChromeSettingsStore } from "@/stores/useChromeSettingsStore";
import { useThemeStore } from "@/stores/useThemeStore";
import { usePrivacyShield } from "@/hooks/usePrivacyShield";
import { NoticeHost } from "@/components/providers/NoticeHost";
import { PersistenceBanner } from "@/components/settings/PersistenceBanner";
import { CurrencySelectSheet } from "@/components/settings/CurrencySelectSheet";
import { WipeAllConfirmModal } from "@/components/settings/WipeAllConfirmModal";
import { InstallPromptCard } from "@/components/pwa/InstallPromptCard";
import { getStorageEstimate, type StorageEstimateResult } from "@/utils/storagePersistence";
import { formatCents, parseAmountToCents, type SupportedCurrency } from "@/utils/money";
import {
  formatThresholdInputValue,
  resolveLargeAmountThreshold,
} from "@/utils/largeAmountConfirm";
import { toast } from "@/lib/toast";
import { THEME_LABELS } from "@/lib/theme-config";

const CURRENCY_SYMBOLS: Record<SupportedCurrency, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  INR: "₹",
};

export default function SettingsPage() {
  const getRepository = useRepository();
  const liveSettings = useLiveSettings();
  const allTransactions = useLiveAllTransactions();
  const categories = useLiveCategories();

  const theme = useThemeStore((s) => s.theme);
  const reduceTransparency = useThemeStore((s) => s.reduceTransparency);
  const setReduceTransparency = useThemeStore((s) => s.setReduceTransparency);

  const { enabled: isPrivacyShield, setEnabled: setPrivacyShield } = usePrivacyShield();

  const isReduceTransparency =
    liveSettings?.reduceTransparency ?? reduceTransparency;
  // Haptics/audio come from the post-mount chrome snapshot so the always-on
  // shell does not statically import the Dexie live-query seam (issue #5).
  const isHapticsEnabled = useChromeSettingsStore(
    (s) => s.hapticFeedbackEnabled
  );
  const isAudioTickEnabled =
    useChromeSettingsStore((s) => s.audioTickEnabled) ?? false;
  const setChromeHaptics = useChromeSettingsStore(
    (s) => s.setHapticFeedbackEnabled
  );
  const setChromeAudioTick = useChromeSettingsStore(
    (s) => s.setAudioTickEnabled
  );
  const currentCurrency = (liveSettings?.currencyCode ?? "USD") as SupportedCurrency;

  const [isCurrencySheetOpen, setIsCurrencySheetOpen] = useState(false);
  const [isWipeModalOpen, setIsWipeModalOpen] = useState(false);
  const [isThresholdEditorOpen, setIsThresholdEditorOpen] = useState(false);
  const [thresholdInput, setThresholdInput] = useState("");
  const [thresholdError, setThresholdError] = useState<string | null>(null);
  const [savingThreshold, setSavingThreshold] = useState(false);
  const [storageInfo, setStorageInfo] = useState<StorageEstimateResult | null>(null);

  const resolvedThreshold = resolveLargeAmountThreshold(liveSettings);

  useEffect(() => {
    if (!isThresholdEditorOpen) return;
    setThresholdInput(formatThresholdInputValue(resolvedThreshold.effectiveCents));
    setThresholdError(null);
  }, [isThresholdEditorOpen, resolvedThreshold.effectiveCents, currentCurrency]);

  useEffect(() => {
    async function loadStorage() {
      const estimate = await getStorageEstimate();
      setStorageInfo(estimate);
    }
    loadStorage();
  }, [allTransactions?.length, categories?.length]);

  const handleToggleTransparency = async (checked: boolean) => {
    setReduceTransparency(checked);
    try {
      const repo = await getRepository();
      await repo.updateSettings({ reduceTransparency: checked });
    } catch {
      // Degrades silently
    }
  };

  const handleToggleHaptics = async (checked: boolean) => {
    const previous = isHapticsEnabled;
    setChromeHaptics(checked);
    try {
      const repo = await getRepository();
      await repo.updateSettings({ hapticFeedbackEnabled: checked });
    } catch {
      setChromeHaptics(previous);
    }
  };

  const handleToggleAudioTick = async (checked: boolean) => {
    const previous = isAudioTickEnabled;
    setChromeAudioTick(checked);
    try {
      const repo = await getRepository();
      await repo.updateSettings({
        audioTickEnabled: checked,
        audioTickPrompt: {
          status: "settings",
          decidedAt: new Date().toISOString(),
        },
      });
    } catch {
      setChromeAudioTick(previous);
    }
  };

  const handleTogglePrivacyShield = async (checked: boolean) => {
    try {
      await setPrivacyShield(checked);
    } catch {
      // Handled in hook
    }
  };

  const persistThreshold = async (
    nextValue: number | undefined,
    failureMessage: string
  ) => {
    setSavingThreshold(true);
    setThresholdError(null);
    try {
      const repo = await getRepository();
      await repo.updateSettings({ largeAmountConfirmThresholdCents: nextValue });
      setIsThresholdEditorOpen(false);
    } catch {
      setThresholdError(failureMessage);
    } finally {
      setSavingThreshold(false);
    }
  };

  const handleSaveThreshold = async () => {
    const parsed = parseAmountToCents(thresholdInput);
    if (parsed === null) {
      setThresholdError("Enter 0 (to turn off) or a positive amount up to 9 digits.");
      return;
    }
    await persistThreshold(parsed, "Could not save confirmation threshold.");
  };

  const handleDisableThreshold = () =>
    persistThreshold(0, "Could not turn off large-amount confirmation.");

  const handleResetThreshold = () =>
    persistThreshold(undefined, "Could not reset confirmation threshold.");

  const handleExportCsv = async () => {
    try {
      toast.info("Generating CSV export...");
      const { exportTransactionsToCsv } = await import("@/services/export/csvExporter");
      const txs = allTransactions ?? [];
      const cats = categories ?? [];
      exportTransactionsToCsv(txs, cats, currentCurrency);
      toast.success("CSV export downloaded.");
    } catch {
      toast.error("Failed to export CSV.");
    }
  };

  return (
    <div className="p-container-margin max-w-lg mx-auto pb-content-clearance">
      {/* Header */}
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-headline font-semibold text-text-primary">
          Settings
        </h1>
      </header>

      <NoticeHost className="mb-6" />

      {/* Persistence & Snapshot Reminder Banners */}
      <PersistenceBanner />

      {/* PWA Install Card */}
      <InstallPromptCard />

      <div className="space-y-6">
        {/* Vault Status Card */}
        <section aria-label="Vault Overview" className="stagger-reveal">
          <Link
            href="/settings/backup"
            prefetch={false}
            data-testid="settings-vault-card"
            className="block rounded-hero border border-hairline bg-card p-card-padding hover:border-accent transition-all shadow-sm group"
          >
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-accent/10 text-accent flex items-center justify-center">
                  <Database size={20} />
                </div>
                <div>
                  <h2 className="text-title font-semibold text-text-primary">
                    AuraSpend Local Vault
                  </h2>
                  <p className="text-[12px] text-text-secondary">
                    {/* P0-06: only backups are encrypted (AES-GCM); the
                        on-device database is not — say exactly that. */}
                    Stored only on this device · Backups encrypted (AES-256)
                  </p>
                </div>
              </div>
              <ChevronRight size={18} className="text-text-secondary group-hover:text-accent transition-colors" />
            </div>
            <div className="flex justify-between items-center pt-3 text-sm">
              <span className="text-text-secondary">Local Data Size</span>
              <span className="font-semibold text-text-primary tabular">
                {allTransactions?.length ?? 0} Transactions
              </span>
            </div>
          </Link>
        </section>

        {/* Appearance Group */}
        <section aria-label="Appearance Settings" className="space-y-2">
          <h2 className="text-label uppercase tracking-wider text-text-secondary font-semibold px-1">
            Appearance
          </h2>
          <div className="rounded-hero border border-hairline bg-card divide-y divide-hairline overflow-hidden">
            {/* Theme Picker Navigation */}
            <Link
              href="/settings/theme"
              prefetch={false}
              data-testid="settings-theme-link"
              className="flex items-center justify-between p-4 hover:bg-hairline/50 transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-accent/10 text-accent flex items-center justify-center">
                  <Palette size={18} />
                </div>
                <span className="text-body font-medium text-text-primary">
                  Theme & Accent
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-text-secondary">
                <span className="text-sm font-medium" data-testid="settings-current-theme">
                  {THEME_LABELS[theme] ?? theme}
                </span>
                <ChevronRight size={16} />
              </div>
            </Link>

            {/* Reduce Transparency Toggle */}
            <label className="flex items-center justify-between p-4 cursor-pointer">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-canvas text-text-primary border border-hairline flex items-center justify-center">
                  <Eye size={18} />
                </div>
                <div>
                  <span
                    id="settings-transparency-label"
                    className="block text-body font-medium text-text-primary"
                  >
                    Reduce Transparency
                  </span>
                  <span className="block text-[12px] text-text-secondary" id="settings-transparency-desc">
                    Solid background materials
                  </span>
                </div>
              </div>
              <span className="relative inline-flex items-center shrink-0">
                <input
                  type="checkbox"
                  data-testid="settings-transparency-toggle"
                  aria-labelledby="settings-transparency-label"
                  aria-describedby="settings-transparency-desc"
                  checked={isReduceTransparency}
                  onChange={(e) => handleToggleTransparency(e.target.checked)}
                  className="sr-only peer"
                />
                <span className="block w-11 h-6 bg-hairline peer-focus:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent" />
              </span>
            </label>
          </div>
        </section>

        {/* Data Group */}
        <section aria-label="Data Settings" className="space-y-2">
          <h2 className="text-label uppercase tracking-wider text-text-secondary font-semibold px-1">
            Data & Backup
          </h2>
          <div className="rounded-hero border border-hairline bg-card divide-y divide-hairline overflow-hidden">
            {/* Backup & Restore */}
            <Link
              href="/settings/backup"
              prefetch={false}
              data-testid="settings-backup-link"
              className="flex items-center justify-between p-4 hover:bg-hairline/50 transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-accent/10 text-accent flex items-center justify-center">
                  <Lock size={18} />
                </div>
                <span className="text-body font-medium text-text-primary">
                  Backup & Restore Vault
                </span>
              </div>
              <ChevronRight size={18} className="text-text-secondary" />
            </Link>

            {/* Export CSV Data */}
            <button
              type="button"
              onClick={handleExportCsv}
              data-testid="settings-export-csv-button"
              className="w-full flex items-center justify-between p-4 hover:bg-hairline/50 transition-colors text-left"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-canvas text-text-primary border border-hairline flex items-center justify-center">
                  <Download size={18} />
                </div>
                <div>
                  <span className="block text-body font-medium text-text-primary">
                    Export Transactions (CSV)
                  </span>
                  <span className="block text-[12px] text-text-secondary">
                    UTF-8 BOM formatted spreadsheet
                  </span>
                </div>
              </div>
              <ChevronRight size={18} className="text-text-secondary" />
            </button>
          </div>
        </section>

        {/* Preferences Group */}
        <section aria-label="Preferences" className="space-y-2">
          <h2 className="text-label uppercase tracking-wider text-text-secondary font-semibold px-1">
            Preferences
          </h2>
          <div className="rounded-hero border border-hairline bg-card divide-y divide-hairline overflow-hidden">
            {/* Currency Select */}
            <button
              type="button"
              onClick={() => setIsCurrencySheetOpen(true)}
              data-testid="settings-currency-button"
              className="w-full flex items-center justify-between p-4 hover:bg-hairline/50 transition-colors text-left"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-accent/10 text-accent flex items-center justify-center">
                  <CircleDollarSign size={18} />
                </div>
                <span className="text-body font-medium text-text-primary">
                  Currency
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-text-secondary">
                <span className="text-sm font-semibold tabular" data-testid="settings-current-currency">
                  {currentCurrency} ({CURRENCY_SYMBOLS[currentCurrency]})
                </span>
                <ChevronRight size={16} />
              </div>
            </button>

            {/* Large-amount quick-log confirmation threshold (#20) */}
            <div>
              <button
                type="button"
                aria-expanded={isThresholdEditorOpen}
                onClick={() => setIsThresholdEditorOpen((open) => !open)}
                data-testid="settings-large-amount-button"
                className="w-full flex items-center justify-between gap-3 p-4 hover:bg-hairline/50 transition-colors text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-canvas text-text-primary border border-hairline flex items-center justify-center shrink-0">
                    <ShieldAlert size={18} />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-body font-medium text-text-primary">
                      Large-Amount Confirmation
                    </span>
                    <span className="block text-[12px] text-text-secondary">
                      Ask before Quick-Log saves at or above limit (0 = never)
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-text-secondary shrink-0">
                  <span
                    className="text-sm font-semibold tabular currency-sensitive"
                    data-testid="settings-large-amount-value"
                  >
                    {liveSettings === undefined
                      ? "..."
                      : resolvedThreshold.isDisabled
                        ? "Off (0)"
                        : resolvedThreshold.isDefault
                          ? `${formatCents(resolvedThreshold.effectiveCents, currentCurrency)} (Default)`
                          : formatCents(resolvedThreshold.effectiveCents, currentCurrency)}
                  </span>
                  <ChevronRight
                    size={16}
                    className={isThresholdEditorOpen ? "rotate-90 transition-transform" : "transition-transform"}
                  />
                </div>
              </button>

              {isThresholdEditorOpen ? (
                <div
                  data-testid="settings-large-amount-editor"
                  className="border-t border-hairline bg-canvas px-4 py-3 space-y-3"
                >
                  <label
                    htmlFor="settings-large-amount-input"
                    className="block text-label uppercase tracking-wider text-text-secondary font-semibold"
                  >
                    Confirmation threshold ({currentCurrency})
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="flex flex-1 items-center gap-1.5 rounded-xl border border-hairline bg-card px-3 focus-within:border-accent">
                      <span className="text-sm font-semibold text-text-secondary">
                        {CURRENCY_SYMBOLS[currentCurrency]}
                      </span>
                      <input
                        id="settings-large-amount-input"
                        inputMode="decimal"
                        value={thresholdInput}
                        disabled={savingThreshold}
                        onChange={(e) => {
                          setThresholdInput(e.target.value);
                          setThresholdError(null);
                        }}
                        placeholder="0"
                        data-testid="settings-large-amount-input"
                        aria-invalid={thresholdError !== null || undefined}
                        className="min-h-11 w-full bg-transparent text-body font-semibold tabular text-text-primary focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={savingThreshold}
                      onClick={() => void handleSaveThreshold()}
                      data-testid="settings-large-amount-save"
                      className="min-h-11 rounded-xl bg-accent px-4 text-body font-semibold text-on-accent transition-opacity hover:opacity-90 disabled:opacity-40"
                    >
                      Save
                    </button>
                  </div>
                  {thresholdError ? (
                    <p
                      role="alert"
                      data-testid="settings-large-amount-error"
                      className="text-sm text-coral"
                    >
                      {thresholdError}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingThreshold}
                      onClick={() => void handleDisableThreshold()}
                      data-testid="settings-large-amount-disable"
                      className="min-h-11 rounded-xl border border-hairline bg-card px-3 text-sm font-medium text-text-primary hover:bg-hairline/40 disabled:opacity-40"
                    >
                      Never ask (0)
                    </button>
                    {!resolvedThreshold.isDefault ? (
                      <button
                        type="button"
                        disabled={savingThreshold}
                        onClick={() => void handleResetThreshold()}
                        data-testid="settings-large-amount-reset"
                        className="min-h-11 rounded-xl border border-hairline bg-card px-3 text-sm font-medium text-text-primary hover:bg-hairline/40 disabled:opacity-40"
                      >
                        Reset to default
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={savingThreshold}
                      onClick={() => setIsThresholdEditorOpen(false)}
                      data-testid="settings-large-amount-cancel"
                      className="min-h-11 rounded-xl px-3 text-sm font-medium text-text-secondary hover:text-text-primary disabled:opacity-40"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Privacy Shield Toggle */}
            <label className="flex items-center justify-between p-4 cursor-pointer">
              <div className="flex items-center gap-3 pr-2">
                <div className="w-8 h-8 rounded-lg bg-accent/10 text-accent flex items-center justify-center shrink-0">
                  <Shield size={18} />
                </div>
                <div>
                  <span
                    id="settings-privacy-shield-label"
                    className="block text-body font-medium text-text-primary"
                  >
                    Privacy Shield
                  </span>
                  <span className="block text-[12px] text-text-secondary" id="settings-privacy-shield-desc">
                    Blur money values + protect app-switcher previews
                  </span>
                </div>
              </div>
              <span className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  data-testid="settings-privacy-shield-toggle"
                  aria-labelledby="settings-privacy-shield-label"
                  aria-describedby="settings-privacy-shield-desc"
                  checked={isPrivacyShield}
                  onChange={(e) => handleTogglePrivacyShield(e.target.checked)}
                  className="sr-only peer"
                />
                <span className="block w-11 h-6 bg-hairline peer-focus:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent" />
              </span>
            </label>

            {/* Haptics Master Toggle */}
            <label className="flex items-center justify-between p-4 cursor-pointer">
              <div className="flex items-center gap-3 pr-2">
                <div className="w-8 h-8 rounded-lg bg-canvas text-text-primary border border-hairline flex items-center justify-center shrink-0">
                  <Vibrate size={18} />
                </div>
                <div>
                  <span
                    id="settings-haptics-label"
                    className="block text-body font-medium text-text-primary"
                  >
                    Haptic Feedback
                  </span>
                  <span className="block text-[12px] text-text-secondary" id="settings-haptics-desc">
                    Tactile response on taps and interactions
                  </span>
                </div>
              </div>
              <span className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  data-testid="settings-haptics-toggle"
                  aria-labelledby="settings-haptics-label"
                  aria-describedby="settings-haptics-desc"
                  checked={isHapticsEnabled}
                  onChange={(e) => handleToggleHaptics(e.target.checked)}
                  className="sr-only peer"
                />
                <span className="block w-11 h-6 bg-hairline peer-focus:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent" />
              </span>
            </label>

            {/* Tier-3 audio tick (P2-10): the only tactile channel iOS gets.
                Nested under the master — OFF while the master is OFF. */}
            <label className="flex items-center justify-between p-4 cursor-pointer">
              <div className="flex items-center gap-3 pr-2">
                <div className="w-8 h-8 rounded-lg bg-canvas text-text-primary border border-hairline flex items-center justify-center shrink-0">
                  <Volume2 size={18} />
                </div>
                <div>
                  <span
                    id="settings-audio-tick-label"
                    className="block text-body font-medium text-text-primary"
                  >
                    Sound Tick
                  </span>
                  <span className="block text-[12px] text-text-secondary" id="settings-audio-tick-desc">
                    Short tick on taps · plays even in silent mode
                  </span>
                </div>
              </div>
              <span className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  data-testid="settings-audio-tick-toggle"
                  aria-labelledby="settings-audio-tick-label"
                  aria-describedby="settings-audio-tick-desc"
                  checked={isAudioTickEnabled}
                  disabled={!isHapticsEnabled}
                  onChange={(e) => handleToggleAudioTick(e.target.checked)}
                  className="sr-only peer"
                />
                <span className="block w-11 h-6 bg-hairline peer-focus:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent peer-disabled:opacity-40" />
              </span>
            </label>
          </div>
        </section>

        {/* About & Diagnostics Group */}
        <section aria-label="About AuraSpend" className="space-y-2">
          <h2 className="text-label uppercase tracking-wider text-text-secondary font-semibold px-1">
            About
          </h2>
          <div className="rounded-hero border border-hairline bg-card divide-y divide-hairline overflow-hidden p-4 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2 text-text-secondary">
                <Info size={16} />
                <span>Version</span>
              </div>
              <span className="font-semibold text-text-primary" data-testid="settings-version">
                v4.0-alpha
              </span>
            </div>

            <div className="pt-3 flex items-center justify-between text-sm">
              <div className="flex items-center gap-2 text-text-secondary">
                <HardDrive size={16} />
                <span>Storage Quota</span>
              </div>
              <span className="font-semibold text-text-primary tabular" data-testid="settings-storage-estimate">
                {storageInfo
                  ? `${storageInfo.formattedUsage} of ${storageInfo.formattedQuota}`
                  : "Estimating..."}
              </span>
            </div>

            <div className="pt-3 text-xs text-text-secondary leading-relaxed">
              AuraSpend is an offline-first financial manager. All data remains exclusively on your device.
            </div>
          </div>
        </section>

        {/* Danger Zone */}
        <section aria-label="Danger Zone" className="space-y-2 pt-2">
          <div className="rounded-hero border border-coral/30 bg-card overflow-hidden">
            <button
              type="button"
              onClick={() => setIsWipeModalOpen(true)}
              data-testid="settings-wipe-button"
              className="w-full flex items-center justify-between p-4 hover:bg-coral/5 transition-colors text-left"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-coral/10 text-coral flex items-center justify-center shrink-0">
                  <Trash2 size={18} />
                </div>
                <div>
                  <span className="block text-body font-semibold text-coral">
                    Erase All Data
                  </span>
                  <span className="block text-[12px] text-text-secondary">
                    Irreversible reset of all local databases
                  </span>
                </div>
              </div>
              <ChevronRight size={18} className="text-coral shrink-0" />
            </button>
          </div>
        </section>
      </div>

      {/* Currency Selector Sheet */}
      <CurrencySelectSheet
        isOpen={isCurrencySheetOpen}
        currentCurrency={currentCurrency}
        onClose={() => setIsCurrencySheetOpen(false)}
        onSelect={(code) => toast.success(`Currency changed to ${code}`)}
      />

      {/* Wipe Confirmation Modal */}
      <WipeAllConfirmModal
        isOpen={isWipeModalOpen}
        onClose={() => setIsWipeModalOpen(false)}
        onSuccess={() => toast.success("All local data has been erased.")}
      />
    </div>
  );
}
