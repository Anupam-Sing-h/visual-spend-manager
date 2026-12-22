"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ShieldCheck,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Trash2,
  ChevronRight,
  HardDrive,
} from "lucide-react";
import { BackupPasswordModal } from "@/components/settings/BackupPasswordModal";
import { RestoreModal } from "@/components/settings/RestoreModal";
import { WipeAllConfirmModal } from "@/components/settings/WipeAllConfirmModal";
import { useLiveSettings, useLiveAllTransactions, useLiveCategories } from "@/services/storage/live";
import { getStorageEstimate, type StorageEstimateResult, requestStoragePersistence } from "@/utils/storagePersistence";
import { format, parseISO } from "date-fns";
import { toast } from "@/lib/toast";
import { NoticeHost } from "@/components/providers/NoticeHost";

export default function BackupVaultPage() {
  const settings = useLiveSettings();
  const allTransactions = useLiveAllTransactions();
  const categories = useLiveCategories();

  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isRestoreModalOpen, setIsRestoreModalOpen] = useState(false);
  const [isWipeModalOpen, setIsWipeModalOpen] = useState(false);
  const [storageInfo, setStorageInfo] = useState<StorageEstimateResult | null>(null);
  const [persistenceStatus, setPersistenceStatus] = useState<string>("Checking...");

  useEffect(() => {
    async function loadDiagnostics() {
      const estimate = await getStorageEstimate();
      setStorageInfo(estimate);

      const persist = await requestStoragePersistence();
      if (!persist.supported) {
        setPersistenceStatus("Unsupported");
      } else {
        setPersistenceStatus(persist.persisted ? "Durable (Granted)" : "Best-Effort (Denied)");
      }
    }

    loadDiagnostics();
  }, [allTransactions?.length, categories?.length]);

  const handleExportCsv = async () => {
    try {
      toast.info("Generating CSV export...");
      const { exportTransactionsToCsv } = await import("@/services/export/csvExporter");
      const txs = allTransactions ?? [];
      const cats = categories ?? [];
      exportTransactionsToCsv(txs, cats, settings?.currencyCode ?? "USD");
      toast.success("CSV export downloaded.");
    } catch {
      toast.error("Failed to export CSV.");
    }
  };

  const formattedLastSnapshot = settings?.lastSnapshotAt
    ? format(parseISO(settings.lastSnapshotAt), "MMM d, yyyy · h:mm a")
    : "Never";

  return (
    <div className="p-container-margin max-w-lg mx-auto pb-content-clearance">
      {/* Top bar */}
      <header className="mb-6 flex items-center justify-between">
        <Link
          href="/settings"
          data-testid="backup-back-button"
          className="flex min-h-11 items-center gap-1 text-accent text-body font-medium hover:opacity-80 transition-opacity"
        >
          <ChevronLeft size={20} strokeWidth={2} />
          Settings
        </Link>
        <h1 className="text-title font-semibold text-text-primary">
          Backup & Restore
        </h1>
        <div className="w-16" />
      </header>

      <NoticeHost className="mb-6" />

      <div className="space-y-6">
        {/* Vault Status Hero Card */}
        <section
          data-testid="vault-status-hero"
          className="rounded-hero border border-hairline bg-card p-6 flex flex-col items-center text-center shadow-sm"
        >
          <div className="w-16 h-16 rounded-full bg-accent/15 text-accent flex items-center justify-center mb-3">
            <ShieldCheck size={36} strokeWidth={2} />
          </div>
          <h2 className="text-title font-semibold text-text-primary mb-0.5">
            Secure Vault Active
          </h2>
          <p className="text-[13px] text-text-secondary mb-5" data-testid="last-snapshot-label">
            Last Snapshot: {formattedLastSnapshot}
          </p>

          <div className="grid grid-cols-2 gap-4 w-full pt-4 border-t border-hairline">
            <div className="flex flex-col items-center">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-text-secondary mb-1">
                TRANSACTIONS
              </span>
              <span
                data-testid="vault-transaction-count"
                className="text-currency tabular font-semibold text-text-primary"
              >
                {allTransactions?.length ?? 0}
              </span>
            </div>
            <div className="flex flex-col items-center border-l border-hairline">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-text-secondary mb-1">
                CATEGORIES
              </span>
              <span
                data-testid="vault-category-count"
                className="text-currency tabular font-semibold text-text-primary"
              >
                {categories?.length ?? 0}
              </span>
            </div>
          </div>
        </section>

        {/* Create Backup Section */}
        <section aria-label="Create Backup" className="space-y-2">
          <h3 className="text-label uppercase tracking-wider text-text-secondary font-semibold px-1">
            Create Backup
          </h3>
          <div className="rounded-hero border border-hairline bg-card divide-y divide-hairline overflow-hidden">
            {/* Encrypted JSON Backup */}
            <button
              type="button"
              onClick={() => setIsBackupModalOpen(true)}
              data-testid="download-backup-action"
              className="w-full flex items-center justify-between p-4 hover:bg-hairline/50 transition-colors text-left"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-full bg-accent/10 text-accent flex items-center justify-center shrink-0">
                  <Download size={20} />
                </div>
                <div>
                  <span className="block text-body font-medium text-text-primary">
                    Download Encrypted Backup (.aura.json)
                  </span>
                  <span className="block text-[12px] text-text-secondary">
                    AES-GCM-256 encrypted complete snapshot
                  </span>
                </div>
              </div>
              <ChevronRight size={18} className="text-text-secondary shrink-0" />
            </button>

            {/* CSV Export */}
            <button
              type="button"
              onClick={handleExportCsv}
              data-testid="export-csv-action"
              className="w-full flex items-center justify-between p-4 hover:bg-hairline/50 transition-colors text-left"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-full bg-canvas border border-hairline text-text-primary flex items-center justify-center shrink-0">
                  <FileSpreadsheet size={20} />
                </div>
                <div>
                  <span className="block text-body font-medium text-text-primary">
                    Export All Transactions as CSV
                  </span>
                  <span className="block text-[12px] text-text-secondary">
                    UTF-8 BOM formatted for spreadsheets
                  </span>
                </div>
              </div>
              <ChevronRight size={18} className="text-text-secondary shrink-0" />
            </button>
          </div>
        </section>

        {/* Restore Section */}
        <section aria-label="Restore Data" className="space-y-2">
          <h3 className="text-label uppercase tracking-wider text-text-secondary font-semibold px-1">
            Restore Data
          </h3>
          <div className="rounded-hero border border-hairline bg-card overflow-hidden">
            <button
              type="button"
              onClick={() => setIsRestoreModalOpen(true)}
              data-testid="restore-data-action"
              className="w-full flex items-center justify-between p-4 hover:bg-hairline/50 transition-colors text-left"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-full bg-amber/10 text-amber flex items-center justify-center shrink-0">
                  <RotateCcw size={20} />
                </div>
                <div>
                  <span className="block text-body font-medium text-amber">
                    Restore from Backup File
                  </span>
                  <span className="block text-[12px] text-text-secondary">
                    Replaces current database with validated snapshot
                  </span>
                </div>
              </div>
              <ChevronRight size={18} className="text-text-secondary shrink-0" />
            </button>
          </div>
        </section>

        {/* Storage Diagnostics */}
        <section aria-label="Storage Quota & Diagnostics" className="space-y-2">
          <h3 className="text-label uppercase tracking-wider text-text-secondary font-semibold px-1">
            Storage Diagnostics
          </h3>
          <div className="rounded-hero border border-hairline bg-card p-4 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2 text-text-secondary">
                <HardDrive size={16} />
                <span>IndexedDB Storage</span>
              </div>
              <span className="font-semibold text-text-primary tabular" data-testid="storage-usage-value">
                {storageInfo
                  ? `${storageInfo.formattedUsage} used of ${storageInfo.formattedQuota}`
                  : "Estimating..."}
              </span>
            </div>

            {storageInfo ? (
              <div className="h-1.5 w-full bg-hairline rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent rounded-full transition-all"
                  style={{ width: `${Math.max(2, storageInfo.percentUsed)}%` }}
                />
              </div>
            ) : null}

            <div className="pt-2 border-t border-hairline flex items-center justify-between text-xs text-text-secondary">
              <span>Persistence Mode:</span>
              <span className="font-medium text-text-primary" data-testid="storage-persistence-status">
                {persistenceStatus}
              </span>
            </div>
          </div>
        </section>

        {/* Danger Zone */}
        <section aria-label="Danger Zone" className="space-y-2 pt-2">
          <h3 className="text-label uppercase tracking-wider text-coral font-semibold px-1">
            Danger Zone
          </h3>
          <div className="rounded-hero border border-coral/30 bg-card overflow-hidden">
            <button
              type="button"
              onClick={() => setIsWipeModalOpen(true)}
              data-testid="erase-all-data-action"
              className="w-full flex items-center justify-between p-4 hover:bg-coral/5 transition-colors text-left"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-full bg-coral/10 text-coral flex items-center justify-center shrink-0">
                  <Trash2 size={20} />
                </div>
                <div>
                  <span className="block text-body font-semibold text-coral">
                    Erase All Data
                  </span>
                  <span className="block text-[12px] text-text-secondary">
                    Permanent unrecoverable wipe of all local stores
                  </span>
                </div>
              </div>
              <ChevronRight size={18} className="text-coral shrink-0" />
            </button>
          </div>
        </section>

        <p className="text-[12px] text-text-secondary text-center px-4 leading-relaxed">
          Your encrypted snapshots contain your complete transaction history, custom categories, monthly budgets, and attached receipts. Passwords are never sent over the network.
        </p>
      </div>

      {/* Modals */}
      <BackupPasswordModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
        onSuccess={(filename) => toast.success(`Backup created: ${filename}`)}
      />
      <RestoreModal
        isOpen={isRestoreModalOpen}
        onClose={() => setIsRestoreModalOpen(false)}
        onSuccess={() => toast.success("Snapshot restored successfully.")}
      />
      <WipeAllConfirmModal
        isOpen={isWipeModalOpen}
        onClose={() => setIsWipeModalOpen(false)}
        onSuccess={() => toast.success("All data has been erased.")}
      />
    </div>
  );
}
