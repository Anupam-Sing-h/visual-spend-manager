"use client";

import { useEffect, useState } from "react";

/**
 * Debounced value (S05-T09 · 200 ms search debounce).
 * The debounced copy lags the live value by `delayMs`; a keystroke storm
 * issues exactly one downstream query burst (proven by spy-count test).
 */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
