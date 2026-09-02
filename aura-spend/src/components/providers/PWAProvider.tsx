"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { bootstrapStoragePersistence } from "@/utils/storagePersistence";

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export interface PWAContextValue {
  isOnline: boolean;
  registration: ServiceWorkerRegistration | null;
  updateAvailable: boolean;
  applyUpdate: () => void;
  canInstall: boolean;
  isInstalled: boolean;
  promptInstall: () => Promise<boolean>;
}

const PWAContext = createContext<PWAContextValue | null>(null);

function readOnline(): boolean {
  return typeof window === "undefined" ? true : window.navigator.onLine;
}

const RELOAD_GUARD_KEY = "auraspend_sw_reload_guard";

/**
 * PWAProvider (Sprint 07 · TECH §9.2 · Invariants I08 / I24).
 * Manages:
 * - Online / Offline connectivity detection
 * - Serwist ServiceWorker registration & update lifecycle
 * - Waiting worker detection for prompt-mode updates with reload loop guard
 * - Standalone installability & beforeinstallprompt event capture
 */
export function PWAProvider({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState<boolean>(readOnline);
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState<boolean>(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(false);

  // 1. Online / Offline listeners & Storage Persistence Bootstrap (I09) & RSC Cache Warming (I08)
  useEffect(() => {
    bootstrapStoragePersistence().catch(() => {});

    // Warm next-rsc-payloads cache in the background for instant offline navigation
    if (typeof window !== "undefined" && "caches" in window && navigator.onLine) {
      const payloads = [
        "/index.txt",
        "/categories.txt",
        "/reports.txt",
        "/settings.txt",
        "/ledger.txt",
      ];
      caches.open("next-rsc-payloads").then((cache) => {
        payloads.forEach((url) => {
          fetch(url)
            .then((res) => {
              if (res.ok) cache.put(url, res);
            })
            .catch(() => {});
        });
      }).catch(() => {});
    }

    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  // 2. Standalone detection & install prompt capture
  useEffect(() => {
    if (typeof window === "undefined") return;

    // Check if running in standalone mode
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
      document.referrer.includes("android-app://");

    setIsInstalled(isStandalone);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  // 3. Service Worker registration & update listeners
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      process.env.NODE_ENV === "development"
    ) {
      return;
    }

    let isSubscribed = true;

    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((reg) => {
        if (!isSubscribed) return;
        setRegistration(reg);

        // Check if there is already a waiting worker
        if (reg.waiting) {
          setWaitingWorker(reg.waiting);
          setUpdateAvailable(true);
        }

        // Listen for new installing workers
        reg.addEventListener("updatefound", () => {
          const newWorker = reg.installing;
          if (!newWorker) return;

          newWorker.addEventListener("statechange", () => {
            if (
              newWorker.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              setWaitingWorker(newWorker);
              setUpdateAvailable(true);
            }
          });
        });
      })
      .catch((err) => {
        // Registration failed or unsupported environment
        console.warn("[AuraSpend PWA] Service worker registration failed:", err);
      });

    // Guarded reload on controllerchange (Invariant I24)
    let refreshing = false;
    const hadControllerOnBoot = !!navigator.serviceWorker.controller;
    const handleControllerChange = () => {
      if (refreshing) return;
      // On first boot/install (no controller initially), claiming does not require a page reload
      if (!hadControllerOnBoot) return;
      refreshing = true;

      // Loop guard: prevent infinite reload loops
      const reloadGuard = sessionStorage.getItem(RELOAD_GUARD_KEY);
      const now = Date.now();
      if (reloadGuard && now - parseInt(reloadGuard, 10) < 10000) {
        // Less than 10s since last guarded reload -> abort to protect user session
        console.warn("[AuraSpend PWA] Update reload loop suppressed by guard");
        return;
      }
      sessionStorage.setItem(RELOAD_GUARD_KEY, String(now));
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);

    return () => {
      isSubscribed = false;
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
    };
  }, []);

  // 4. Apply Update action (post SKIP_WAITING to waiting worker)
  const applyUpdate = useCallback(() => {
    if (!waitingWorker) {
      if (registration?.waiting) {
        registration.waiting.postMessage({ type: "SKIP_WAITING" });
      }
      return;
    }
    waitingWorker.postMessage({ type: "SKIP_WAITING" });
  }, [waitingWorker, registration]);

  // 5. Prompt install action
  const promptInstall = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setIsInstalled(true);
        setDeferredPrompt(null);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [deferredPrompt]);

  const value = useMemo<PWAContextValue>(
    () => ({
      isOnline,
      registration,
      updateAvailable,
      applyUpdate,
      canInstall: !!deferredPrompt && !isInstalled,
      isInstalled,
      promptInstall,
    }),
    [
      isOnline,
      registration,
      updateAvailable,
      applyUpdate,
      deferredPrompt,
      isInstalled,
      promptInstall,
    ]
  );

  return <PWAContext value={value}>{children}</PWAContext>;
}

export function usePWA(): PWAContextValue {
  const ctx = useContext(PWAContext);
  if (!ctx) throw new Error("usePWA must be used within <PWAProvider>");
  return ctx;
}
