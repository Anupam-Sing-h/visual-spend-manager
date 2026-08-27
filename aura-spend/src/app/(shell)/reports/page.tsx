import { ClientOnly } from "@/components/common/ClientOnly";
import { ReportsHome } from "@/components/reports/ReportsHome";

export default function ReportsPage() {
  // I06 — live queries + localStorage-backed month state are client-only;
  // prerender renders nothing and hydration swaps in the shell.
  return (
    <ClientOnly>
      <ReportsHome />
    </ClientOnly>
  );
}
