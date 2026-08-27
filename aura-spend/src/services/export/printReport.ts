/**
 * Print Report Launcher (S06-T10 · TECH §14.2 · PRD FR-RPT-03).
 */

export function openPrintReport(monthIso: string): void {
  if (typeof window === "undefined") return;
  const url = `/print/report?month=${encodeURIComponent(monthIso)}`;
  window.open(url, "_blank", "noopener,noreferrer");
}
