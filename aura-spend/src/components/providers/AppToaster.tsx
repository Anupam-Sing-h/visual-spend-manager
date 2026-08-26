"use client";

import { useEffect, useState } from "react";
import type { ToasterProps } from "sonner";

/**
 * Global toast surface (undo-delete, save confirmations; the SW update
 * toast joins in Sprint 07).
 *
 * sonner is loaded ASYNC post-mount (I21): the toast surface is only needed
 * when a toast actually fires, so its bytes stay out of every route's
 * initial graph.
 */
export function AppToaster() {
  const [Toaster, setToaster] = useState<React.ComponentType<ToasterProps> | null>(null);

  useEffect(() => {
    let alive = true;
    void import("sonner").then((module) => {
      if (alive) setToaster(() => module.Toaster);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (Toaster === null) return null;

  return (
    <Toaster
      position="top-center"
      duration={5000}
      toastOptions={{
        style: {
          background: "var(--glass-surface-nested)",
          border: "0.5px solid var(--glass-border)",
          color: "var(--text-primary)",
          backdropFilter:
            "blur(var(--glass-blur)) saturate(var(--glass-saturation))",
        },
      }}
    />
  );
}
