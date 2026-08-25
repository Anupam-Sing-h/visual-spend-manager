"use client";

import { Toaster } from "sonner";

/**
 * Global toast surface (undo-delete, save confirmations; the SW update
 * toast joins in Sprint 07). Client island so the root layout stays a
 * server component.
 */
export function AppToaster() {
  return (
    <Toaster
      position="top-center"
      duration={5000}
      toastOptions={{
        style: {
          background: "var(--glass-surface-nested)",
          border: "0.5px solid var(--glass-border)",
          color: "var(--text-primary)",
          backdropFilter: "blur(var(--glass-blur)) saturate(var(--glass-saturation))",
        },
      }}
    />
  );
}
