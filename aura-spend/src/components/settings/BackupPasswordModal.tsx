"use client";

import { useState } from "react";
import { Lock, Eye, EyeOff, X, Download } from "lucide-react";
import { GlassButton } from "@/components/common/GlassButton";
import { calculatePasswordStrength } from "@/utils/passwordStrength";
import { encryptSnapshot } from "@/services/security/cryptoVault";
import { useRepository } from "@/components/providers/StorageProvider";
import { NoticeHost } from "@/components/providers/NoticeHost";
import { format } from "date-fns";

interface BackupPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (filename: string) => void;
}

export function BackupPasswordModal({
  isOpen,
  onClose,
  onSuccess,
}: BackupPasswordModalProps) {
  const getRepository = useRepository();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const strength = calculatePasswordStrength(password);
  const passwordsMatch = password === confirmPassword;
  const canSubmit = strength.isValid && passwordsMatch && !isProcessing;

  const handleCreateBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setIsProcessing(true);
    setErrorMessage(null);

    // Yield to the event loop so the UI reflects loading state before PBKDF2 key derivation & encryption
    await new Promise((resolve) => setTimeout(resolve, 0));

    try {
      const repo = await getRepository();
      // 1. Serialize all records (I13 exception for receipts)
      const snapshot = await repo.createBackupSnapshot();

      // 2. Encrypt with PBKDF2 (600k) + AES-GCM-256
      const envelope = await encryptSnapshot(snapshot, password);

      // 3. Create blob URL and trigger offline browser download
      const todayStr = format(new Date(), "yyyy-MM-dd");
      const filename = `${todayStr}.aura.json`;
      const jsonBlob = new Blob([JSON.stringify(envelope, null, 2)], {
        type: "application/json",
      });
      const downloadUrl = URL.createObjectURL(jsonBlob);

      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(downloadUrl);

      // 4. Update lastSnapshotAt timestamp in settings
      const nowIso = new Date().toISOString();
      await repo.updateSettings({ lastSnapshotAt: nowIso });

      onSuccess(filename);
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to generate encrypted backup."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-hero border border-hairline bg-card p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          data-testid="backup-modal-close"
          className="absolute top-4 right-4 p-1 rounded-full text-text-secondary hover:text-text-primary transition-colors"
        >
          <X size={20} />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-full bg-accent/15 text-accent flex items-center justify-center">
            <Lock size={20} />
          </div>
          <div>
            <h2 id="backup-modal-title" className="text-title font-semibold text-text-primary">
              Encrypt Backup Snapshot
            </h2>
            <p className="text-[12px] text-text-secondary">
              AES-GCM-256 with PBKDF2 (600,000 rounds)
            </p>
          </div>
        </div>

        <NoticeHost scope="overlay" className="mb-4" />

        <p className="text-body text-text-secondary text-sm mb-4">
          Choose a strong password to protect your financial snapshot. AuraSpend does not store your password anywhere.
        </p>

        <form onSubmit={handleCreateBackup} className="space-y-4">
          {/* Password Input */}
          <div>
            <label
              htmlFor="backup-password"
              className="block text-label uppercase text-text-secondary mb-1"
            >
              Password (min. 8 characters)
            </label>
            <div className="relative">
              <input
                id="backup-password"
                data-testid="backup-password-input"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter strong password"
                autoFocus
                className="w-full min-h-11 rounded-card border border-hairline bg-canvas px-3 pr-10 text-body text-text-primary focus-visible:ring-2 focus-visible:ring-accent"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary hover:text-text-primary"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            {/* Strength Meter Bar */}
            {password.length > 0 ? (
              <div className="mt-2 space-y-1" data-testid="password-strength-meter">
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-text-secondary">Strength:</span>
                  <span className="font-semibold text-text-primary">
                    {strength.label}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-hairline rounded-full overflow-hidden flex gap-1">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div
                      key={idx}
                      className={`h-full flex-1 rounded-full transition-colors ${
                        idx < strength.score ? strength.colorClass : "bg-transparent"
                      }`}
                    />
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* Confirm Password */}
          <div>
            <label
              htmlFor="backup-confirm-password"
              className="block text-label uppercase text-text-secondary mb-1"
            >
              Confirm Password
            </label>
            <input
              id="backup-confirm-password"
              data-testid="backup-confirm-password-input"
              type={showPassword ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              className="w-full min-h-11 rounded-card border border-hairline bg-canvas px-3 text-body text-text-primary focus-visible:ring-2 focus-visible:ring-accent"
            />
            {confirmPassword.length > 0 && !passwordsMatch ? (
              <p className="mt-1 text-[12px] text-coral">
                Passwords do not match.
              </p>
            ) : null}
          </div>

          {errorMessage ? (
            <div className="p-3 rounded-card bg-coral/10 border border-coral/30 text-coral text-sm">
              {errorMessage}
            </div>
          ) : null}

          <div className="pt-2 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 flex-1 rounded-full border border-hairline bg-canvas text-body font-medium text-text-secondary hover:text-text-primary transition-colors"
            >
              Cancel
            </button>
            <GlassButton
              type="submit"
              variant="solid"
              disabled={!canSubmit}
              data-testid="backup-download-submit"
              className="min-h-11 flex-1 font-semibold"
            >
              <Download size={18} className="mr-1.5" />
              {isProcessing ? "Encrypting..." : "Download Backup"}
            </GlassButton>
          </div>
        </form>
      </div>
    </div>
  );
}
