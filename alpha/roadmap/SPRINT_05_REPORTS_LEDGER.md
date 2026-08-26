# Sprint 05 — Reports, Charts & Master Ledger

**Status:** ✔ complete  
**Phase:** 1 · **Depends on:** Sprint 03 + Sprint 04 · **Tickets:** 11 · **Screens:** 10–13  
**Gate owned:** **G1 — Chart kit sufficiency** (T08) — **PASS** (`reports/SPRINT_05_GATE_G1.md`)

**Session context to load:** master protocol · `@alpha/PRD.md` (§6.3, §7.7–7.8) · `@alpha/TECH_STACK.md` (§15 chart kit spec, §18 budgets) · `@design/UI_DESIGN_SPEC.md`  
**Stitch context:** `../../stitch/screens/e0944ac7f9d94c239bb1e38a8ee44409_monthly_report_overview.html` · `da1c6014557d4483aabd6afd1a8f93f2_monthly_report_categories.html` · `2390ae6d49bc4b81876758de4de5c768_monthly_report_trends.html` · `c11b464a3da34c20b5548a266865c656_transaction_ledger.html`

### 🚀 Quick Launch (paste into a fresh AI chat)

```text
You are implementing Sprint 05 of AuraSpend v4.0-alpha.
Work order: @alpha/roadmap/SPRINT_05_REPORTS_LEDGER.md  (this file)
Priority: this file → @alpha/TECH_STACK.md (§15 chart kit, §18 budgets) → @alpha/PRD.md
        (§7.7–7.8) → @alpha/DEVOPS.md → @design/UI_DESIGN_SPEC.md
Stitch context: four screen HTMLs listed above — visual acceptance criteria.
Preflight: Sprints 03 AND 04 complete (rollups + grouped-subtotal utils available).
Owns GATE G1 at T08: custom SVG kit vs Recharts — formal evidence-based verdict.
All report figures must reconcile to integer-cent truth (S02 contracts).
Tickets strictly S05-T01 … T11. End with the Sprint Report (per-ticket evidence).
```

---

## Sprint Objective
Build the analytics tier: monthly overview with burn-rate projection, the interactive donut drill-down, velocity trends, and the searchable/filterable master ledger — all powered by a ≤3 KB custom SVG chart kit and reconciling to the exact integer-cent truth of Sprint 02.

## Prerequisites
- [x] Tree rollups (S04-T01), daily summaries (S02-T06), grouped-subtotal util (S03-T06) available.
- [x] Ledger route placeholder exists from shell.

## Ticket Tracker
| ID | Ticket | Status |
| :--- | :--- | :--- |
| S05-T01 | Reports route shell & sub-tab state | ✔ |
| S05-T02 | Overview: hero cashflow + inflow/outflow + top-3 | ✔ |
| S05-T03 | GaugeArc burn-rate projection | ✔ |
| S05-T04 | DonutChart interactive drill-down | ✔ |
| S05-T05 | Sub-category breakdown view + ledger deep-links | ✔ |
| S05-T06 | CumulativeLine vs budget ceiling w/ scrubber | ✔ |
| S05-T07 | VelocityBars weekday/weekend + peak days | ✔ |
| S05-T08 | **GATE G1** — chart kit sufficiency review | ✔ |
| S05-T09 | Ledger search & combined filters | ✔ |
| S05-T10 | Ledger grouping, sticky headers & windowing | ✔ |
| S05-T11 | Chart accessibility pack | ✔ |

---

### S05-T01 — Reports Route Shell & Sub-Tab State
- **Depends on:** S01-T04
- **Objective:** Overview/Categories/Trends sub-tabs with preserved per-tab state and lazy section mounting.
- **Spec:** PRD §5 journey J3; Screen 10 layout.
- **Invariants:** I14 (no flicker between sub-tabs), I21 (charts mount only here).
- **Deliverables:** `reports/page.tsx` segmented control; per-section dynamic imports.
- **Verification:**
  - [ ] Switching sub-tabs never remounts the reports shell nor refetches unchanged month data (profiler assertions).
  - [ ] Active month selector state shared across all three sections (single source test).
  - [ ] Chart chunks appear as separate lazy bundles in analyzer output (budget attribution proof for §18).

### S05-T02 — Overview: Hero Cashflow + Inflow/Outflow + Top-3
- **Depends on:** S05-T01
- **Objective:** Net-cashflow hero card, income-vs-expense KPI pair, top-3 category preview rows.
- **Spec:** PRD FR-RPT-01; stitch `e0944ac7…`.
- **Invariants:** I16, I01.
- **Deliverables:** `MetricCard` components + selectors deriving net/inflow/outflow/top3 from live month data.
- **Verification:**
  - [ ] Reconciliation suite: overview figures equal independent recomputation over raw transactions (property test on seeded months incl. income + tombstones edge).
  - [ ] Negative-net months render gracefully (styling + sign conventions tested).
  - [ ] Top-3 ties broken deterministically; fewer-than-3 categories degrade elegantly.
  - [ ] Numbers tabular-aligned; currency via shared formatter only.

### S05-T03 — GaugeArc Burn-Rate Projection
- **Depends on:** S05-T02
- **Objective:** 270° projection gauge with 75%/100% threshold ticks.
- **Spec:** PRD FR-RPT-01 gauge; TECH §15 GaugeArc row; reuses T04 projection helper semantics from S03-T04 (shared util, no duplicate math).
- **Deliverables:** `components/charts/GaugeArc.tsx` (pure SVG, data-driven props).
- **Verification:**
  - [ ] Arc math golden tests: 0%, 75%, 100%, 150% inputs produce asserted path endpoints; >100% clamps visually while numeric label shows true value.
  - [ ] Tick marks at thresholds verified geometrically; amber/coral token classes applied at crossings.
  - [ ] Component ≤1.5 KB gzipped contribution (bundle assertion); respects reduced-motion.

### S05-T04 — DonutChart Interactive Drill-Down
- **Depends on:** S05-T01, S04-T01
- **Objective:** Category donut with center total; segment pullout tri-synced with legend and ranked list.
- **Spec:** PRD FR-RPT-02 display half; TECH §15 DonutChart row; stitch `da1c6014…`.
- **Invariants:** I16 center label, I21 lazy-mounted.
- **Deliverables:** `components/charts/DonutChart.tsx`, `RankedCategoryList.tsx`; hover/tap sync store slice.
- **Verification:**
  - [ ] Segment arcs proportional to exact cent shares (math tests: share = cents/total, arc lengths sum to full circle within float epsilon of stroke-dasharray domain).
  - [ ] Tri-sync: tapping segment highlights legend row + list row AND pullout translates along bisector — matrix-tested both directions (list→arc too).
  - [ ] Zero-spend month renders empty-state donut (documented visual), not NaN paths (regression test included).
  - [ ] Pullout uses transform only (compositor-friendly trace check).

### S05-T05 — Sub-Category Breakdown + Ledger Deep-Links
- **Depends on:** S05-T04
- **Objective:** Tap-through: category segment → its children ranked → "View in Ledger" pre-filtered hand-off.
- **Spec:** PRD FR-RPT-02 drill half + deep-link clause; FR-LDG-02 filter contract alignment.
- **Deliverables:** drill-down panel state machine (category→children→back), deep-link navigation carrying `{categoryIds subtree}` filter params consumed by ledger (contract documented for S05-T09).
- **Verification:**
  - [ ] Deep-link round-trip: report selection produces ledger showing EXACTLY that subtree's transactions (integration cross-route test).
  - [ ] Parent-with-direct-transactions edge (spend on non-leaf) represented correctly in both levels (fixture).
  - [ ] Back returns to identical scroll/state (state preservation test).

### S05-T06 — CumulativeLine vs Budget Ceiling + Scrubber
- **Depends on:** S05-T01
- **Objective:** MTD cumulative polyline against dashed ceiling with touch scrubber readout.
- **Spec:** PRD FR-RPT-03a; TECH §15 CumulativeLine row; stitch `2390ae6d…`.
- **Deliverables:** `CumulativeLine.tsx` + scrub interaction hook; points derived from daily summary cumulative fold.
- **Verification:**
  - [ ] Polyline vertices equal cumulative sums exactly (golden fixture incl. zero-spend days).
  - [ ] Scrubber snaps to nearest day; tooltip shows date + running total matching series value (interaction tests).
  - [ ] Ceiling dashed line at cap; projected-EOM marker optional flag rendered when enabled.
  - [ ] Touch scrubbing does not scroll page (touch-action assertions); works with pointer events on desktop.

### S05-T07 — VelocityBars Weekday/Weekend + Peak Days
- **Depends on:** S05-T01
- **Objective:** Weekday-vs-weekend averages paired bars plus peak-5 days list, mutually highlight-linked.
- **Spec:** PRD FR-RPT-03b; TECH §15 VelocityBars row.
- **Deliverables:** `VelocityBars.tsx`, `PeakDaysList.tsx`; bucket math util (weekday=Mon–Fri convention documented).
- **Verification:**
  - [ ] Bucket averages unit-proven on fixtures spanning full weeks; empty buckets handled.
  - [ ] Tap bar ⇄ highlight peak entry sync (both directions tested).
  - [ ] Bars animate height via transform; values labeled tabular.

### S05-T08 — GATE G1: Chart Kit Sufficiency Review
- **Depends on:** S05-T03..T07
- **Objective:** Formal decision: custom kit passes or Recharts adoption is triggered (ADR reopen).
- **Spec:** PRD §15 gate G1 definition; TECH ADR-09/ADR-16 conditions; §18 budgets.
- **Deliverables:** Gate evaluation report: bundle deltas (must be ≤40 KB incremental route total), interaction smoothness traces, a11y audit status, visual parity vs stitches; decision record; IF fail → install recharts lazily in reports route, reimplement failing charts behind same prop interfaces, append ADR row.
- **Verification:**
  - [ ] Report contains measured evidence per criterion (not opinions): KB numbers, trace files, axe results.
  - [ ] Decision recorded + TECH_STACK §23 updated either way.
  - [ ] If adopted: re-run T03/T04/T06/T07 verification suites against replacement components — ALL still pass (interface-parity proof).
  - [ ] Budget §18 reports-route line still satisfied post-decision (CI green).

### S05-T09 — Ledger Search & Combined Filters
- **Depends on:** S05-T05 (deep-link contract), S02-T09
- **Objective:** Debounced substring search + Type·Category-subtree·Date-range chips composing cleanly.
- **Spec:** PRD FR-LDG-01/02; stitch `c11b4644…`.
- **Deliverables:** `ledger/page.tsx` query layer (client-side over indexed sets; debounced 200 ms), active-filter chip bar with clear-all.
- **Verification:**
  - [ ] Search matches note/category-name/tag case-insensitively; results correct under every single-filter and representative multi-filter combinations (truth-table tests).
  - [ ] Debounce proven: keystroke storm issues one query burst (spy count).
  - [ ] Deep-link filter from reports applies identically to manual chip selection (parity test).
  - [ ] Empty-result states per FR-X-02; clear-all resets URL-less state deterministically.

### S05-T10 — Ledger Grouping, Sticky Headers & Windowing
- **Depends on:** S05-T09
- **Objective:** Reverse-chronological day groups with sticky headers and virtualized rendering for large datasets.
- **Spec:** PRD FR-LDG-03/04; NFR performance on big months.
- **Deliverables:** grouped list renderer (reuses S03-T06 subtotal util), sticky date header behavior, windowed row virtualization.
- **Verification:**
  - [ ] Seeded 2,000-tx month scrolls ≥55 fps in trace (long-task check); memory stable (no node explosion).
  - [ ] Sticky headers pin/unpin correctly at group boundaries incl. Today/Yesterday labeling rules (date-boundary mocked tests).
  - [ ] Income rows visually distinguished; amounts tabular; row tap opens edit sheet from S03-T11.
  - [ ] Group totals reconcile with KPI card for same period (cross-check assertion).

### S05-T11 — Chart Accessibility Pack
- **Depends on:** S05-T03..T07
- **Objective:** Every chart speaks: role/aria summaries + hidden data-table fallbacks.
- **Spec:** TECH §15 accessibility clause; PRD §8.4.
- **Deliverables:** shared `<ChartA11ySummary>` pattern + per-chart table fallbacks.
- **Verification:**
  - [ ] Each chart exposes accurate auto-generated summary ("August 2026: Food & Dining 42%…") — string-building unit tests.
  - [ ] Screen-reader smoke (axe + manual NVDA/VoiceOver notes) documented per chart.
  - [ ] Hidden tables mirror visible data EXACTLY (drift-prevention test comparing DOM table to props).
  - [ ] Keyboard-only run-through of reports route completes without traps (tab-order script).

## Sprint Exit Criteria
All tickets ✔ (incl. formal G1 record) · reconciliation suites prove reports == ledger == calendar truth · budgets hold · continuous audits #1–#3 green · sprint report.
