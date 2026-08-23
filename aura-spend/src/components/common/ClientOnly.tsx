"use client";

import { useEffect, useState } from "react";

interface ClientOnlyProps {
  children: React.ReactNode;
  /** Rendered during SSR/prerender and before hydration. Defaults to null. */
  fallback?: React.ReactNode;
}

/**
 * I06 — SSR-Safe Client Boundary: renders `fallback` (nothing by default)
 * during the prerender pass and swaps in children after mount. Wrap any
 * subtree that touches window / navigator / indexedDB.
 */
export function ClientOnly({ children, fallback = null }: ClientOnlyProps) {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  return <>{isMounted ? children : fallback}</>;
}
