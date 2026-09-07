/**
 * Print Report Launcher (S06-T10 · TECH §14.2 · PRD FR-RPT-03).
 *
 * Optional `filters` narrow the statement to a filtered view (ledger
 * export): they travel as query params so the print route — a fresh page
 * load with no access to the opener's Zustand state — can re-apply the
 * exact same pure filter pipeline (`filterLedgerTransactions`).
 */
export interface PrintReportFilters {
  q?: string;
  type?: string;
  cat?: string;
  from?: string;
  to?: string;
}

export function buildPrintReportUrl(
  monthIso: string,
  filters?: PrintReportFilters
): string {
  const params = new URLSearchParams();
  params.set("month", monthIso);
  if (filters?.q?.trim()) params.set("q", filters.q.trim());
  if (filters?.type && filters.type !== "all") params.set("type", filters.type);
  if (filters?.cat) params.set("cat", filters.cat);
  if (filters?.from) params.set("from", filters.from);
  if (filters?.to) params.set("to", filters.to);
  return `/print/report?${params.toString()}`;
}

export function openPrintReport(
  monthIso: string,
  filters?: PrintReportFilters
): void {
  if (typeof window === "undefined") return;
  window.open(buildPrintReportUrl(monthIso, filters), "_blank", "noopener,noreferrer");
}
