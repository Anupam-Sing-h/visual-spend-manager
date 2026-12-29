"use client";

import { Share, PlusSquare, Check, X } from "lucide-react";
import { NoticeHost } from "@/components/providers/NoticeHost";

interface IOSInstallSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

export function IOSInstallSheet({ isOpen, onClose }: IOSInstallSheetProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ios-install-title"
      data-testid="ios-install-sheet"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200"
    >
      <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-hero border border-hairline bg-card p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <h2 id="ios-install-title" className="text-title font-semibold text-text-primary">
            Install on iPhone / iPad
          </h2>
          <button
            type="button"
            onClick={onClose}
            data-testid="close-ios-install-sheet"
            className="p-1 rounded-full text-text-secondary hover:text-text-primary"
            aria-label="Close instructions"
          >
            <X size={20} />
          </button>
        </div>

        <NoticeHost scope="overlay" className="mb-4" />

        <p className="text-body text-text-secondary text-sm">
          Install AuraSpend to your Home Screen for instant offline access and native fullscreen experience.
        </p>

        <div className="space-y-4 pt-1">
          <div className="flex items-start gap-3.5">
            <div className="w-8 h-8 rounded-full bg-accent/15 text-accent flex items-center justify-center shrink-0 font-semibold text-sm">
              1
            </div>
            <div className="text-sm">
              <p className="font-medium text-text-primary flex items-center gap-1.5">
                Tap the <Share size={16} className="text-accent inline" /> Share button
              </p>
              <p className="text-text-secondary text-xs mt-0.5">
                Located in Safari&apos;s bottom toolbar on iPhone or top right on iPad.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <div className="w-8 h-8 rounded-full bg-accent/15 text-accent flex items-center justify-center shrink-0 font-semibold text-sm">
              2
            </div>
            <div className="text-sm">
              <p className="font-medium text-text-primary flex items-center gap-1.5">
                Select <PlusSquare size={16} className="text-accent inline" /> &ldquo;Add to Home Screen&rdquo;
              </p>
              <p className="text-text-secondary text-xs mt-0.5">
                Scroll down in the share menu until you see the Add to Home Screen option.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <div className="w-8 h-8 rounded-full bg-emerald/15 text-emerald flex items-center justify-center shrink-0 font-semibold text-sm">
              3
            </div>
            <div className="text-sm">
              <p className="font-medium text-text-primary flex items-center gap-1.5">
                Tap <Check size={16} className="text-emerald inline" /> &ldquo;Add&rdquo;
              </p>
              <p className="text-text-secondary text-xs mt-0.5">
                Tap Add in the top-right corner to place AuraSpend on your home screen.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-full bg-accent text-on-accent font-medium text-sm hover:opacity-90 transition-opacity"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
