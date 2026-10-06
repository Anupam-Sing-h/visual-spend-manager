"use client";

import { useState, useEffect } from "react";
import { Download, CheckCircle2, Share2, Smartphone } from "lucide-react";
import { usePWA } from "@/components/providers/PWAProvider";
import { IOSInstallSheet } from "./IOSInstallSheet";

export function InstallPromptCard() {
  const { canInstall, isInstalled, promptInstall } = usePWA();
  const [isIos, setIsIos] = useState(false);
  const [isIosSheetOpen, setIsIosSheetOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const ua = window.navigator.userAgent;
    const isIosDevice =
      /iPad|iPhone|iPod/.test(ua) && !(window as unknown as { MSStream?: unknown }).MSStream;
    setIsIos(isIosDevice);
  }, []);

  if (isInstalled) {
    return (
      <div
        data-testid="pwa-installed-badge"
        className="rounded-hero border border-emerald/30 bg-emerald/10 p-4 flex items-center justify-between"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-emerald/20 text-emerald flex items-center justify-center shrink-0">
            <CheckCircle2 size={20} strokeWidth={2} />
          </div>
          <div>
            <span className="block text-body font-medium text-text-primary">
              AuraSpend is Installed
            </span>
            <span className="block text-[12px] text-text-secondary">
              Running in standalone offline-first mode
            </span>
          </div>
        </div>
      </div>
    );
  }

  // If on iOS and not standalone -> show iOS A2HS button
  if (isIos) {
    return (
      <>
        <div
          data-testid="pwa-ios-install-card"
          className="rounded-hero border border-hairline bg-card p-4 flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-accent/15 text-accent flex items-center justify-center shrink-0">
              <Share2 size={20} />
            </div>
            <div>
              <span className="block text-body font-medium text-text-primary">
                Install on iPhone / iPad
              </span>
              <span className="block text-[12px] text-text-secondary">
                Add to Home Screen for fullscreen offline use
              </span>
            </div>
          </div>
          <button
            type="button"
            data-testid="open-ios-install-sheet"
            onClick={() => setIsIosSheetOpen(true)}
            className="px-3.5 py-1.5 rounded-full bg-accent text-on-accent text-sm font-medium hover:opacity-90 transition-opacity"
          >
            Instructions
          </button>
        </div>

        <IOSInstallSheet
          isOpen={isIosSheetOpen}
          onClose={() => setIsIosSheetOpen(false)}
        />
      </>
    );
  }

  // Android / Desktop install prompt
  return (
    <div
      data-testid="pwa-install-card"
      className="rounded-hero border border-hairline bg-card p-4 flex items-center justify-between"
    >
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-accent/15 text-accent flex items-center justify-center shrink-0">
          <Smartphone size={20} />
        </div>
        <div>
          <span className="block text-body font-medium text-text-primary">
            Install AuraSpend App
          </span>
          <span className="block text-[12px] text-text-secondary">
            {canInstall
              ? "Fast 1-tap install for offline access"
              : "Access standalone features on desktop or Android"}
          </span>
        </div>
      </div>
      {canInstall ? (
        <button
          type="button"
          data-testid="pwa-install-button"
          onClick={() => promptInstall()}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-accent text-on-accent text-sm font-medium hover:opacity-90 transition-opacity"
        >
          <Download size={15} />
          Install
        </button>
      ) : (
        <span className="text-xs text-text-secondary px-2">Web App</span>
      )}
    </div>
  );
}
