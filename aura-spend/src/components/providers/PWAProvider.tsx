"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

interface PWAContextValue {
  isOnline: boolean;
  /**
   * Skeleton only — Serwist registration, update toast flow (I24) and
   * install/persistence ladders arrive with Sprint 07.
   */
  updateAvailable: false;
}

const PWAContext = createContext<PWAContextValue | null>(null);

function readOnline(): boolean {
  return typeof window === "undefined" ? true : window.navigator.onLine;
}

/**
 * PWA skeleton (Sprint 01): exposes connectivity so feature code has one
 * seam to consume; deliberately registers NO service worker yet.
 */
export function PWAProvider({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState<boolean>(readOnline);

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  const value = useMemo(() => ({ isOnline, updateAvailable: false as const }), [isOnline]);

  return <PWAContext value={value}>{children}</PWAContext>;
}

export function usePWA(): PWAContextValue {
  const ctx = useContext(PWAContext);
  if (!ctx) throw new Error("usePWA must be used within <PWAProvider>");
  return ctx;
}
