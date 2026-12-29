import { ClientOnly } from "@/components/common/ClientOnly";
import { NoticeHost } from "@/components/providers/NoticeHost";
import { LedgerViewLoader } from "@/components/ledger/LedgerViewLoader";

export default function LedgerPage() {
  // I06 — live queries + localStorage-backed filter state are client-only.
  return (
    <div className="p-container-margin pb-content-clearance">
      <h1 className="text-headline text-text-primary">Transactions</h1>
      <NoticeHost className="mt-stack-gap" />
      <div className="mt-stack-gap">
        <ClientOnly fallback={<div data-testid="ledger-loading" className="h-64 animate-pulse rounded-card border border-hairline bg-card" />}>
          <LedgerViewLoader />
        </ClientOnly>
      </div>
    </div>
  );
}
