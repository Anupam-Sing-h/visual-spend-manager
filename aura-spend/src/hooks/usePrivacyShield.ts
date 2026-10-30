"use client";

import { useEffect, useState, useCallback } from "react";
import { createStorageAdapter } from "@/components/providers/StorageProvider";
import { useChromeSettingsStore } from "@/stores/useChromeSettingsStore";
import { useThemeStore } from "@/stores/useThemeStore";

/**
 * Privacy Shield Engine (PRD FR-SET-04 · TECH §11 · Invariants I07/I17).
 *
 * 1. Global `.currency-sensitive` blur: when active, applies `data-privacy-shield="true"`
 *    to `document.documentElement`, causing all marked money display nodes to blur via CSS filter.
 * 2. App-switcher screenshot protection: when enabled, listens to `visibilitychange`.
 *    If `document.visibilityState === 'hidden'`, renders a full-viewport blur overlay so OS task-switchers
 *    cannot snapshot sensitive financial totals.
 */

export interface PrivacyShieldState {
  enabled: boolean;
  isAppHidden: boolean;
  setEnabled: (enabled: boolean) => Promise<void>;
  toggle: () => Promise<void>;
}

export function usePrivacyShield(): PrivacyShieldState {
  // StorageProvider hydrates this snapshot post-mount; importing
  // `useLiveSettings` here would pull Dexie into the root layout's initial
  // graph (issue #5). The theme store covers the pre-hydration window.
  const hydrated = useChromeSettingsStore((s) => s.hydrated);
  const hydratedShield = useChromeSettingsStore(
    (s) => s.privacyShieldEnabled
  );
  const setHydratedShield = useChromeSettingsStore(
    (s) => s.setPrivacyShieldEnabled
  );
  const storeShield = useThemeStore((s) => s.privacyShield);
  const setStoreShield = useThemeStore((s) => s.setPrivacyShield);

  // Settings row is authoritative once hydrated; the theme store provides
  // immediate optimistic sync before the snapshot arrives.
  const enabled = hydrated ? hydratedShield : storeShield;

  const [isAppHidden, setIsAppHidden] = useState<boolean>(false);

  // Synchronize document attribute with enabled state (pure filter, layout-stable)
  useEffect(() => {
    if (typeof document === "undefined") return;

    if (enabled) {
      document.documentElement.dataset.privacyShield = "true";
    } else {
      delete document.documentElement.dataset.privacyShield;
    }
  }, [enabled]);

  // App-switcher protection via visibilitychange
  useEffect(() => {
    if (typeof document === "undefined") return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden" && enabled) {
        setIsAppHidden(true);
        document.documentElement.dataset.appSwitcherShield = "true";
      } else {
        setIsAppHidden(false);
        delete document.documentElement.dataset.appSwitcherShield;
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      delete document.documentElement?.dataset.appSwitcherShield;
    };
  }, [enabled]);

  const setEnabled = useCallback(
    async (nextEnabled: boolean) => {
      const previous = enabled;
      setStoreShield(nextEnabled);
      setHydratedShield(nextEnabled);
      try {
        const repo = await createStorageAdapter();
        await repo.updateSettings({ privacyShieldEnabled: nextEnabled });
      } catch (err) {
        // Rollback optimistic state if write fails
        setStoreShield(previous);
        setHydratedShield(previous);
        throw err;
      }
    },
    [enabled, setHydratedShield, setStoreShield]
  );

  const toggle = useCallback(async () => {
    await setEnabled(!enabled);
  }, [enabled, setEnabled]);

  return {
    enabled,
    isAppHidden,
    setEnabled,
    toggle,
  };
}
