"use client";

/**
 * Overview sub-tab (S05-T02 fills this in — hero cashflow, KPI pair, top-3).
 * T01 ships the lazy-chunk shell so bundle attribution is provable (I21).
 */
export function OverviewSection() {
  return (
    <div
      data-testid="overview-section"
      className="rounded-card border border-hairline bg-card p-card-padding text-body text-text-secondary"
    >
      Net cashflow hero, inflow/outflow KPIs and top-3 preview land with
      S05-T02.
    </div>
  );
}
