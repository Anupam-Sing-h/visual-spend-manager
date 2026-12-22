"use client";

import { useState } from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";
import { GlassButton } from "@/components/common/GlassButton";
import { useHapticFeedback } from "@/hooks/useHapticFeedback";
import { useRepository } from "@/components/providers/StorageProvider";
import { NoticeHost } from "@/components/providers/NoticeHost";

interface WipeAllConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function WipeAllConfirmModal({
  isOpen,
  onClose,
  onSuccess,
}: WipeAllConfirmModalProps) {
  const getRepository = useRepository();
  const [confirmInput, setConfirmInput] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // P0-12: vault-wipe confirm warns (Tier 1 no-op off-Android).
  const haptics = useHapticFeedback();

  if (!isOpen) return null;

  const isExactDelete = confirmInput === "DELETE";

  const handleWipeData = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isExactDelete || isProcessing) return;

    haptics.error();
    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const repo = await getRepository();
      // Hard purge of every store (FR-VLT-04)
      await repo.clearAllData();
      // Re-seed default settings immediately
      await repo.getSettings();

      onSuccess();
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to purge database."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wipe-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-hero border border-coral/40 bg-card p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          data-testid="wipe-modal-close"
          className="absolute top-4 right-4 p-1 rounded-full text-text-secondary hover:text-text-primary transition-colors"
        >
          <X size={20} />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-full bg-coral/15 text-coral flex items-center justify-center">
            <Trash2 size={20} />
          </div>
          <div>
            <h2 id="wipe-modal-title" className="text-title font-semibold text-coral">
              Danger Zone: Erase All Data
            </h2>
            <p className="text-[12px] text-text-secondary">
              Permanent unrecoverable wipe
            </p>
          </div>
        </div>

        <NoticeHost scope="overlay" className="mb-4" />

        <div className="p-3 rounded-card bg-coral/10 border border-coral/30 text-coral text-xs mb-4 flex items-start gap-2">
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold block">Warning: No Undo Exists</span>
            This action permanently erases all transactions, categories, budgets, and receipt attachments from your local IndexedDB storage.
          </div>
        </div>

        <form onSubmit={handleWipeData} className="space-y-4">
          <div>
            <label
              htmlFor="wipe-confirm-input"
              className="block text-label uppercase text-text-secondary mb-1"
            >
              Type <span className="font-mono font-bold text-coral">DELETE</span> to confirm
            </label>
            <input
              id="wipe-confirm-input"
              data-testid="wipe-confirm-input"
              type="text"
              value={confirmInput}
              onChange={(e) => setConfirmInput(e.target.value)}
              placeholder="DELETE"
              autoFocus
              className="w-full min-h-11 rounded-card border border-hairline bg-canvas px-3 text-body font-mono text-text-primary focus-visible:ring-2 focus-visible:ring-coral"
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
              onClick={onClose}
              className="min-h-11 flex-1 rounded-full border border-hairline bg-canvas text-body font-medium text-text-secondary"
            >
              Cancel
            </button>
            <GlassButton
              type="submit"
              variant="solid"
              disabled={!isExactDelete || isProcessing}
              data-testid="wipe-confirm-submit"
              className="min-h-11 flex-1 font-semibold bg-coral hover:bg-coral/90 text-white disabled:opacity-40"
            >
              {isProcessing ? "Erasing..." : "Erase All Data"}
            </GlassButton>
          </div>
        </form>
      </div>
    </div>
  );
}
