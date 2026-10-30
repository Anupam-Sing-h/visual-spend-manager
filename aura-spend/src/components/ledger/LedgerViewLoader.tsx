"use client";

import dynamic from "next/dynamic";

/**
 * Ledger route content is a client-only async chunk. LedgerView statically
 * imports the live-query seam, so importing it from the route would move the
 * Dexie engine into the ledger's incremental JS budget once the engine is no
 * longer part of the shared calendar baseline (issue #5).
 */
const LedgerView = dynamic(
  () => import("@/components/ledger/LedgerView").then((m) => m.LedgerView),
  {
    ssr: false,
    loading: () => (
      <div
        data-testid="ledger-loading"
        className="h-64 animate-pulse rounded-card border border-hairline bg-card"
      />
    ),
  }
);

export function LedgerViewLoader() {
  return <LedgerView />;
}
