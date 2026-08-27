"use client";

import { usePrivacyShield } from "@/hooks/usePrivacyShield";
import { Shield } from "lucide-react";

/**
 * App-switcher screenshot protection overlay (PRD FR-SET-04).
 * Appears when document is hidden (user switching apps on iOS/Android/desktop)
 * to mask financial amounts from task-switcher previews.
 */
export function PrivacyShieldOverlay() {
  const { enabled, isAppHidden } = usePrivacyShield();

  if (!enabled || !isAppHidden) return null;

  return (
    <div
      data-testid="privacy-shield-overlay"
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-canvas/90 backdrop-blur-2xl transition-opacity duration-150"
      aria-hidden="true"
    >
      <div className="flex flex-col items-center gap-3 p-6 rounded-2xl bg-surface/80 border border-outline-variant shadow-2xl text-center">
        <div className="w-16 h-16 rounded-full bg-accent/15 text-accent flex items-center justify-center">
          <Shield className="w-8 h-8" />
        </div>
        <h2 className="text-card-header font-semibold text-text-primary">
          AuraSpend Privacy Shield
        </h2>
        <p className="text-body text-text-secondary text-sm max-w-xs">
          Financial values are masked while the app is in the background.
        </p>
      </div>
    </div>
  );
}
