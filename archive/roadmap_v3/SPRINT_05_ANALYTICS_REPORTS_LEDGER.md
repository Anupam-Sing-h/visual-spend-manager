# Sprint 05 — Analytics, Reports, Spending Trends & Transaction Ledger

**Sprint Goal:** Build the comprehensive financial reporting hub (Monthly Overview, Interactive Donut Chart with Category Drill-Downs, Spending Velocity & Trends Curves) and the searchable, filterable Master Transaction Ledger with iOS-style sticky date headers.

**Target Screens & Local Prototypes:**
- **Screen 10: Monthly Report — Overview** ([`stitch/screens/e0944ac7f9d94c239bb1e38a8ee44409_monthly_report_overview.html`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/screens/e0944ac7f9d94c239bb1e38a8ee44409_monthly_report_overview.html))
- **Screen 11: Monthly Report — Categories (Donut & Drill-down)** ([`stitch/screens/da1c6014557d4483aabd6afd1a8f93f2_monthly_report_categories.html`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/screens/da1c6014557d4483aabd6afd1a8f93f2_monthly_report_categories.html))
- **Screen 12: Monthly Report — Trends** ([`stitch/screens/2390ae6d49bc4b81876758de4de5c768_monthly_report_trends.html`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/screens/2390ae6d49bc4b81876758de4de5c768_monthly_report_trends.html))
- **Screen 13: Transaction Ledger (Master History)** ([`stitch/screens/c11b464a3da34c20b5548a266865c656_transaction_ledger.html`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/screens/c11b464a3da34c20b5548a266865c656_transaction_ledger.html))

---

## 1. Stories & Ticket Breakdown

### Story 5.1: Monthly Report — Overview & Macro Financial Health
*Objective:* Construct the Tab 3 Overview dashboard with Net Savings Hero Card, Inflow/Outflow gauges, daily burn rate metrics, and top spending categories.

#### Ticket 5.1.1: Screen 10 — Monthly Report: Overview
* **Target Files:** `src/app/(shell)/reports/page.tsx`, `src/components/reports/NetSavingsHeroCard.tsx`, `src/components/reports/VelocityKpiCard.tsx`, `src/components/reports/TopCategoriesCard.tsx`
* **References:** [`UI_DESIGN_SPEC.md` §6 Screen 10](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L551-L596)
* **Implementation Steps:**
  1. Month navigation header (`< August 2026 >`) with client-side `[ 📤 Export ]` action trigger.
  2. Sub-navigation Segmented Control: `[ Overview (Active) | Categories | Trends ]`.
  3. Net Savings Hero Card:
     - Net Savings Rate: `+34.4% ▲` (+2.1% vs July).
     - Total Inflow: `$5,200.00`, Total Outflow: `$3,410.00`.
     - Proportional two-tone progress bar (65.6% outflow).
  4. 2-Column KPI Cards:
     - Daily Average Burn: `$110.00 / day` (on track with $112.90 cap).
     - Peak Spending Day: `Aug 08: $210.00 (Dining)`.
  5. Top 3 Spending Categories card with `View Full Category Breakdown ->` link navigating to Screen 11.

---

### Story 5.2: Category Donut & Interactive Sub-Category Drill-Down
*Objective:* Build the interactive SVG donut chart with segment selection and dynamic sub-category distribution breakdowns.

#### Ticket 5.2.1: Screen 11 — Monthly Report: Categories
* **Target Files:** `src/components/reports/CategoryDonutChart.tsx`, `src/components/reports/SubCategoryDrilldownList.tsx`
* **References:** [`UI_DESIGN_SPEC.md` §6 Screen 11](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L597-L634)
* **Implementation Steps:**
  1. SVG Donut Chart (using Recharts `PieChart` with `Pie` and custom active shape):
     - Center display: `$3,410.00 Total Outflow`.
     - Segments: Housing (48%), Food (25%), Transit (10%), Shopping (9%), Entertainment (5%), Health (3%).
     - Tapping any segment pulls the slice outward by 4px and updates the drill-down card.
  2. Sub-Category Drill-Down Card:
     - Selected Category: Food & Dining ($850.00).
     - Progress bars for Groceries ($520, 61.2%), Restaurants ($210, 24.7%), Cafes ($65, 7.6%), Delivery ($55, 6.5%).
  3. Direct deep-link: `View Filtered Transactions (18) ->` navigating directly to the filtered Transaction Ledger (Screen 13).

---

### Story 5.3: Spending Velocity & Trends Curves
*Objective:* Render time-series spending analysis, weekday vs. weekend burn comparisons, and Month-over-Month delta cards.

#### Ticket 5.3.1: Screen 12 — Monthly Report: Trends
* **Target Files:** `src/components/reports/WeekdayWeekendBurnCard.tsx`, `src/components/reports/DailyVelocityBarChart.tsx`, `src/components/reports/MomComparisonCard.tsx`
* **References:** [`UI_DESIGN_SPEC.md` §6 Screen 12](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L636-L677)
* **Implementation Steps:**
  1. Weekday vs. Weekend Burn Card: Mon–Thu average ($85.00/day) vs. Fri–Sun average ($175.00/day) with surge callout (+105%).
  2. 7-Day Velocity Bar Chart: Recharts `BarChart` comparing daily spend (M–S) against the monthly daily average reference line ($110.00), highlighting peak Saturday (Aug 08).
  3. Month-over-Month Delta Card: Category comparisons with pale mint green (saving) and pale coral red (increased spend) status badges.

---

### Story 5.4: Master Searchable & Filterable Transaction Ledger
*Objective:* Build the full-screen transaction ledger with sticky iOS date section headers and multi-criteria filters.

#### Ticket 5.4.1: Screen 13 — Transaction Ledger
* **Target Files:** `src/app/(shell)/ledger/page.tsx`, `src/components/ledger/LedgerSearchFilterBar.tsx`, `src/components/ledger/DateGroupedTransactionList.tsx`
* **References:** [`UI_DESIGN_SPEC.md` §6 Screen 13](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L679-L713)
* **Implementation Steps:**
  1. Header with back button `< Reports`, title `Transactions`, and `[ ⚡ Filter ]` trigger.
  2. Active Filter Chips row: Dismissible pills `[ (x) Food & Dining ]` and `[ (x) August 2026 ]` with count summary (`18 Records · $850.00`).
  3. Sticky Date Section Headers (e.g., `FRIDAY, AUGUST 14, 2026`, `TOTAL: -$24.50`).
  4. 3-element row anatomy: `[1.5px Stroke Icon Badge] -> [Two-Line Title/Category/Note] -> [Tabular Amount]`.
  5. Ensure bottom Tab Bar is cleanly hidden on this deep sub-screen.

---

## 2. Sprint Acceptance Checklist
- [ ] Tapping donut chart slices animates smoothly and updates the sub-category drill-down instantly.
- [ ] Daily burn calculations match the exact integer cent totals in IndexedDB.
- [ ] Transaction Ledger filters correctly across multiple criteria (category, date range, type).
- [ ] Sticky headers on the Ledger remain crisp and pinned during vertical scroll.
- [ ] Tabular numerals (`tnum`) align all decimal figures vertically.

---

## 3. Ready-to-Use Prompt for Next AI Chat Session

```text
You are an expert Recharts, SVG visualization, and financial ledger engineer executing Sprint 05 for AuraSpend.
Please implement Sprint 05 following the exact specifications in:
- @roadmap/SPRINT_05_ANALYTICS_REPORTS_LEDGER.md
- @UI_DESIGN_SPEC.md (Screens 10, 11, 12, 13)
- @NEXTJS_ARCHITECTURE_SPEC.md

Implement the Monthly Overview, the interactive Recharts Category Donut Chart with segment pullout and sub-category drill-down, the Spending Trends charts, and the Date-Grouped Master Transaction Ledger with sticky iOS headers and search/filtering.
```
