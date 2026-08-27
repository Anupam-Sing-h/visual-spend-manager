"use client";

import { useState, useRef } from "react";
import {
  Upload,
  KeyRound,
  FileCheck,
  AlertTriangle,
  X,
  CheckCircle2,
  Lock,
} from "lucide-react";
import { GlassButton } from "@/components/common/GlassButton";
import { decryptSnapshot, InvalidPasswordError } from "@/services/security/cryptoVault";
import {
  parseSnapshot,
  migrateV30ToV40,
  SnapshotValidationError,
} from "@/utils/validation";
import { DexieRepository } from "@/services/storage/DexieRepository";
import type { BackupSnapshotData } from "@/types/models";

interface RestoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

interface CurrentCounts {
  transactions: number;
  categories: number;
  budgets: number;
  receipts: number;
}

export function RestoreModal({
  isOpen,
  onClose,
  onSuccess,
}: RestoreModalProps) {
  const [step, setStep] = useState<"upload" | "password" | "confirm" | "done">("upload");
  const [fileContent, setFileContent] = useState<unknown | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [password, setPassword] = useState("");
  const [isEncrypted, setIsEncrypted] = useState(false);
  const [pendingSnapshot, setPendingSnapshot] = useState<BackupSnapshotData | null>(null);
  const [currentCounts, setCurrentCounts] = useState<CurrentCounts | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const resetState = () => {
    setStep("upload");
    setFileContent(null);
    setFileName("");
    setPassword("");
    setIsEncrypted(false);
    setPendingSnapshot(null);
    setCurrentCounts(null);
    setErrorMessage(null);
    setIsProcessing(false);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const loadCurrentCounts = async (): Promise<CurrentCounts> => {
    const repo = new DexieRepository();
    const [cats, txs, budgets, receipts] = await Promise.all([
      repo.getAllCategoryNodes(),
      repo.getTransactionsByMonth(new Date().toISOString().slice(0, 7)),
      repo.getBudgetForMonth(new Date().toISOString().slice(0, 7)),
      Promise.resolve([]),
    ]);
    const current = {
      categories: cats.length,
      transactions: txs.length,
      budgets: budgets ? 1 : 0,
      receipts: receipts.length,
    };
    setCurrentCounts(current);
    return current;
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setErrorMessage(null);
    setIsProcessing(true);

    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error("Selected file is not valid JSON.");
      }

      setFileContent(parsed);
      await loadCurrentCounts();

      // Check if it's an encrypted envelope or plaintext snapshot
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "format" in parsed &&
        (parsed as { format?: unknown }).format === "auraspend-vault"
      ) {
        setIsEncrypted(true);
        setStep("password");
      } else {
        // Plaintext v4 or legacy v3.0 snapshot
        setIsEncrypted(false);
        const admitted = parseSnapshot(parsed);
        let snapshotData: BackupSnapshotData;

        if (admitted.kind === "v4") {
          snapshotData = admitted.data;
        } else if (admitted.kind === "legacy-v3.0") {
          snapshotData = migrateV30ToV40(admitted.data);
        } else {
          throw new Error("Unsupported snapshot format.");
        }

        setPendingSnapshot(snapshotData);
        setStep("confirm");
      }
    } catch (err) {
      if (err instanceof SnapshotValidationError) {
        setErrorMessage(
          err.code === "unsupported_version_2_1"
            ? "Vite-era '2.1' snapshots are unsupported (PRD §14)."
            : `Invalid snapshot file: ${err.message}`
        );
      } else {
        setErrorMessage(err instanceof Error ? err.message : "Failed to read snapshot file.");
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDecrypt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || isProcessing) return;

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const decrypted = await decryptSnapshot(fileContent, password);
      setPendingSnapshot(decrypted);
      setStep("confirm");
    } catch (err) {
      if (err instanceof InvalidPasswordError) {
        setErrorMessage("Incorrect password. Please verify and try again.");
      } else {
        setErrorMessage(err instanceof Error ? err.message : "Decryption failed.");
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleExecuteRestore = async () => {
    if (!pendingSnapshot || isProcessing) return;

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const repo = new DexieRepository();
      // Transactional replace-all write
      await repo.restoreFromSnapshot(pendingSnapshot);
      setStep("done");
      onSuccess();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to restore snapshot into database."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="restore-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-md rounded-hero border border-hairline bg-card p-6 shadow-2xl">
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close modal"
          data-testid="restore-modal-close"
          className="absolute top-4 right-4 p-1 rounded-full text-text-secondary hover:text-text-primary transition-colors"
        >
          <X size={20} />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-full bg-accent/15 text-accent flex items-center justify-center">
            {step === "password" ? <Lock size={20} /> : <Upload size={20} />}
          </div>
          <div>
            <h2 id="restore-modal-title" className="text-title font-semibold text-text-primary">
              Restore from Backup
            </h2>
            <p className="text-[12px] text-text-secondary">
              {step === "upload" && "Select a .json or .aura.json file"}
              {step === "password" && "Encrypted vault envelope detected"}
              {step === "confirm" && "Review snapshot summary"}
              {step === "done" && "Restore complete"}
            </p>
          </div>
        </div>

        {/* STEP 1: Upload Dropzone */}
        {step === "upload" && (
          <div className="space-y-4">
            <input
              type="file"
              ref={fileInputRef}
              accept=".json,.aura.json"
              onChange={handleFileSelect}
              className="hidden"
              data-testid="restore-file-input"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              data-testid="restore-dropzone"
              className="w-full flex flex-col items-center justify-center gap-3 p-8 rounded-card border-2 border-dashed border-hairline hover:border-accent bg-canvas/60 hover:bg-canvas transition-all"
            >
              <div className="w-12 h-12 rounded-full bg-accent/10 text-accent flex items-center justify-center">
                <Upload size={24} />
              </div>
              <div className="text-center">
                <span className="block text-body font-medium text-text-primary">
                  Click to select backup file
                </span>
                <span className="block text-[12px] text-text-secondary mt-0.5">
                  Supports .aura.json (encrypted) and .json snapshots
                </span>
              </div>
            </button>

            {errorMessage ? (
              <div className="p-3 rounded-card bg-coral/10 border border-coral/30 text-coral text-sm">
                {errorMessage}
              </div>
            ) : null}
          </div>
        )}

        {/* STEP 2: Password Decryption */}
        {step === "password" && (
          <form onSubmit={handleDecrypt} className="space-y-4">
            <div className="p-3 rounded-card bg-canvas border border-hairline flex items-center gap-2">
              <FileCheck size={18} className="text-accent shrink-0" />
              <span className="text-body text-text-primary truncate text-sm">
                {fileName}
              </span>
            </div>

            <div>
              <label
                htmlFor="restore-password"
                className="block text-label uppercase text-text-secondary mb-1"
              >
                Vault Decryption Password
              </label>
              <input
                id="restore-password"
                data-testid="restore-password-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter snapshot password"
                autoFocus
                className="w-full min-h-11 rounded-card border border-hairline bg-canvas px-3 text-body text-text-primary focus-visible:ring-2 focus-visible:ring-accent"
              />
            </div>

            {errorMessage ? (
              <div className="p-3 rounded-card bg-coral/10 border border-coral/30 text-coral text-sm">
                {errorMessage}
              </div>
            ) : null}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep("upload")}
                className="min-h-11 flex-1 rounded-full border border-hairline bg-canvas text-body font-medium text-text-secondary"
              >
                Back
              </button>
              <GlassButton
                type="submit"
                variant="primary"
                disabled={!password || isProcessing}
                data-testid="restore-decrypt-submit"
                className="min-h-11 flex-1 font-semibold"
              >
                <KeyRound size={18} className="mr-1.5" />
                {isProcessing ? "Decrypting..." : "Decrypt Snapshot"}
              </GlassButton>
            </div>
          </form>
        )}

        {/* STEP 3: Diff Summary & Replace Confirmation */}
        {step === "confirm" && pendingSnapshot && (
          <div className="space-y-4">
            <div className="p-3 rounded-card bg-amber/10 border border-amber/30 text-amber text-xs flex items-start gap-2">
              <AlertTriangle size={18} className="shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold block">Replace-All Confirmation Required:</span>
                Restoring this backup will permanently replace current device data with the incoming snapshot records.
              </div>
            </div>

            {/* Diff Summary Grid */}
            <div className="rounded-card border border-hairline bg-canvas p-3 divide-y divide-hairline text-sm">
              <div className="flex justify-between py-2">
                <span className="text-text-secondary">Transactions</span>
                <span className="font-semibold text-text-primary tabular">
                  {pendingSnapshot.transactions.length} records
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-text-secondary">Categories</span>
                <span className="font-semibold text-text-primary tabular">
                  {pendingSnapshot.categories.length} categories
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-text-secondary">Monthly Budgets</span>
                <span className="font-semibold text-text-primary tabular">
                  {pendingSnapshot.budgets.length} months
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-text-secondary">Receipt Attachments</span>
                <span className="font-semibold text-text-primary tabular">
                  {pendingSnapshot.receipts.length} images
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-text-secondary">Snapshot Version</span>
                <span className="font-semibold text-text-primary">
                  {pendingSnapshot.version} ({pendingSnapshot.format})
                </span>
              </div>
            </div>

            {errorMessage ? (
              <div className="p-3 rounded-card bg-coral/10 border border-coral/30 text-coral text-sm">
                {errorMessage}
              </div>
            ) : null}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={handleClose}
                className="min-h-11 flex-1 rounded-full border border-hairline bg-canvas text-body font-medium text-text-secondary"
              >
                Cancel
              </button>
              <GlassButton
                type="button"
                variant="primary"
                disabled={isProcessing}
                onClick={handleExecuteRestore}
                data-testid="restore-confirm-submit"
                className="min-h-11 flex-1 font-semibold bg-coral hover:bg-coral/90 text-white"
              >
                {isProcessing ? "Restoring..." : "Replace All Data"}
              </GlassButton>
            </div>
          </div>
        )}

        {/* STEP 4: Done */}
        {step === "done" && (
          <div className="space-y-4 text-center py-4">
            <div className="w-16 h-16 rounded-full bg-mint/15 text-mint mx-auto flex items-center justify-center">
              <CheckCircle2 size={32} />
            </div>
            <div>
              <h3 className="text-title font-semibold text-text-primary">
                Data Restored Successfully
              </h3>
              <p className="text-body text-text-secondary text-sm mt-1">
                Your device database has been updated with the snapshot records.
              </p>
            </div>
            <GlassButton
              type="button"
              variant="primary"
              onClick={handleClose}
              data-testid="restore-done-button"
              className="w-full mt-4"
            >
              Done
            </GlassButton>
          </div>
        )}
      </div>
    </div>
  );
}
