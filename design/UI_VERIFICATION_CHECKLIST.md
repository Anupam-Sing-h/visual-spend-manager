# Master UI Verification & QA Checklist / Audit Framework (v3.0)

**Project Name:** AuraSpend (Calendar-Centric Personal Expense Management App)  
**Target Platform:** Mobile-First Offline PWA / Responsive Web App (Optimized for iPhone 390×844pt to Desktop)  
**Design Reference:** Native iOS 18/26 Two-Material Architecture ([`UI_DESIGN_SPEC.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md))  
**Document Purpose:** Comprehensive verification framework, cross-screen consistency audit matrix, and execution prompt for QA engineers, visual reviewers, and automated AI testing agents.

---

## 1. Global UI/UX Verification Matrix

This matrix establishes the primary inspection pillars required to certify that the user interface meets all specifications in [`UI_DESIGN_SPEC.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md) (v3.0) and technical invariants in [`TECH_STACK_SPEC.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/TECH_STACK_SPEC.md).

```
+---------------------------------------------------------------------------------------------------+
|                                  UI/UX AUDIT VERIFICATION MATRIX                                  |
+---+-----------------------------------+-----------------------------------------------------------+
| 1 | Two-Material System Compliance    | Strict separation: Flat Content Layer vs. Liquid Glass.   |
+---+-----------------------------------+-----------------------------------------------------------+
| 2 | Visual & Aesthetic Fidelity       | Apple HIG, System Blue (#007AFF/#0A84FF), 1px Hairlines.   |
+---+-----------------------------------+-----------------------------------------------------------+
| 3 | Typography & Tabular Numerals     | SF Pro/Inter, Tabular Numbers on ALL Currency, Max 3 Sizes|
+---+-----------------------------------+-----------------------------------------------------------+
| 4 | Ergonomic & Touch Standards       | 44×44pt Touch Targets, 8pt Grid, 20px Screen Margins.     |
+---+-----------------------------------+-----------------------------------------------------------+
| 5 | Complete 16-Screen Journey Audit  | Navigation order, state transitions, sub-screens, modals. |
+---+-----------------------------------+-----------------------------------------------------------+
| 6 | Data Model & Rollup Invariants    | 2-Tier Taxonomy, Hare-Niemeyer Budgeting, Integer Cents.  |
+---+-----------------------------------+-----------------------------------------------------------+
| 7 | Offline & Data Vault Engine       | IndexedDB (Dexie), JSON Backup/Restore, PDF/CSV Exports.  |
+---+-----------------------------------+-----------------------------------------------------------+
```

---

## 2. Universal Material & Aesthetic Invariants (Cross-Screen Audit)

Before verifying individual screens, inspect these non-negotiable cross-screen design system rules:

### 2.1 The Two-Material System Boundary Test
- [ ] **M1. Zero Glass on Flat Content:** All screen backgrounds, transaction cards, grouped-list rows, calendar cells, tree canvas/nodes, report cards, form fields, and keypads are **100% solid flat surfaces** with zero backdrop blur, zero opacity passthrough, and zero decorative glow.
- [ ] **M2. Liquid Glass Restriction:** Liquid Glass material (`backdrop-filter: blur(20px) saturate(180%)`, specular top-lit edge, 0.5px lensed rim, diffused shadow) is used **exclusively** on:
  1. The 4-tab bottom navigation bar (Screens 1, 2, 7, 8, 10, 11, 12, 14).
  2. The circular Floating Action Button (FAB).
  3. Modal bottom sheets (Screens 3, 6, and Screen 8's Node Edit Sheet).
  4. Sticky navigation headers during vertical content scroll.
- [ ] **M3. Lensed Top Rim:** All Liquid Glass surfaces feature a thin, soft 0.5–1px top highlight catching ambient light (`linear-gradient(180deg, rgba(255,255,255,0.6) 0%, rgba(255,255,255,0.1) 100%)`).

### 2.2 Color & Contrast Discipline
- [ ] **C1. Single System Accent:** Apple System Blue (`#007AFF` in Light Mode / `#0A84FF` in Dark Mode) is the **only** accent color used for primary CTA buttons, active tabs, selected segment pills, today's date marker, positive income figures, and active tree splines.
- [ ] **C2. Budget Health Palette Isolation:** Pale Mint Green (`#E8F5E9`), Pale Amber (`#FFF8E1`), and Pale Coral Red (`#FFEBEE`) are strictly isolated to:
  - Calendar heatmap cell backgrounds.
  - Category budget progress bars.
  - Month-over-Month trend delta badges.
  *(Never used decoratively or on general buttons/cards).*
- [ ] **C3. Curated Category Badges:** Category icon badges use a muted palette (Orange `#FF9500`, Green `#34C759`, Blue `#007AFF`, Purple `#AF52DE`, Teal `#30B0C7`, Gray `#8E8E93`) with pale-tinted circular backgrounds (15% opacity) and 1.5px stroke icons.
- [ ] **C4. Hairline Borders:** All card boundaries and row separators render with razor-sharp 1px hairlines (`#E5E5EA` light / `#38383A` dark).

### 2.3 Typography & Sizing Standards
- [ ] **T1. Tabular Numbers:** Every currency amount across all screens (calendar cells, transaction lists, KPI cards, donut center, sheets) uses monospaced tabular numerals (`font-variant-numeric: tabular-nums`). Decimal points and digits align strictly in vertical columns.
- [ ] **T2. Max 3 Type Sizes per Screen:** Screens strictly adhere to:
  - *Large Headline:* 28–34px Semibold (Screen titles) / 48–56px Bold (Amount inputs).
  - *Medium Title:* 17px Semibold (Card headers, row titles).
  - *Body / Meta:* 14–15px Regular (Captions, timestamps, secondary labels).
- [ ] **T3. Floating Section Labels:** Grouped-list headers are 13px Uppercase, `#8E8E93`, Semibold, tracked (`0.05em`), and positioned **above** their respective cards, never inside.

### 2.4 Ergonomics & Layout
- [ ] **E1. 44×44pt Minimum Touch Target:** All interactive buttons, chips, calendar date cells, and list rows meet or exceed 44×44pt.
- [ ] **E2. Standard Radii Hierarchy:**
  - Content Cards / List Containers: `14px`.
  - Hero KPI / Metric Summary Cards: `16px`.
  - Liquid Glass Floating Sheets: `28px` (top-left & top-right corners only).
  - Buttons / Filter Chips: `12px` or `9999px` (pill).
- [ ] **E3. Consistent August 2026 Mock Data:** All screens display coherent mock data: Inflow `$5,200.00`, Outflow `$3,410.00`, Food & Dining spend `$850.00` (Groceries `$520.00`, Restaurants `$210.00`, Cafes `$65.00` - over budget, Delivery `$55.00`).

---

## 3. Screen-by-Screen Verification Checklist (16 Screens in First-Open Order)

---

### Phase 1: Calendar Home — Month View (Screen 1)
- [ ] **1.1 Static Header Alignment:** Flat header displays "August 2026" (28px Semibold) with search and settings icons right-aligned.
- [ ] **1.2 Segmented Control:** Segmented control toggles between `[ Month (Active) | Week ]` with smooth pill sliding animation.
- [ ] **1.3 Weekly Budget Card:** Progress bar correctly displays spend velocity ($485.00 / $750.00, 64% used) in pale green.
- [ ] **1.4 7-Column Grid Layout:** 44×44pt date cells with 4–6px gutters, day-of-week headers (M, T, W, T, F, S, S) matching user's start-of-week setting.
- [ ] **1.5 Dynamic Heatmap Tints:**
  - Days `< $60` render Pale Mint tint.
  - Days `$60 – $150` render Pale Amber tint.
  - Days `> $150` render Pale Coral tint.
- [ ] **1.6 Date Indicators:**
  - Today's date (Aug 14) displays a solid `#007AFF` accent blue circle/ring.
  - Days with transactions show a subtle 4px neutral dot.
  - Aug 05 displays a hollow dotted badge indicating a scheduled recurring bill.
- [ ] **1.7 Liquid Glass FAB:** Circular 56×56pt floating action button anchored bottom-right with accent blue tint passthrough, specular top edge, and white `+` icon.
- [ ] **1.8 Global Liquid Glass Tab Bar:** 4 tabs present with "Calendar" highlighted in `#007AFF`.

---

### Phase 2: Calendar Home — Week View (Screen 2)
- [ ] **2.1 Week Strip Navigation:** 7 tall cells (44×64pt) showing current week range (`Aug 10 - Aug 16, 2026`) with paging chevron arrows.
- [ ] **2.2 Selected Day Indicator:** Active day (Aug 14) displays a 2px `#007AFF` border ring.
- [ ] **2.3 Day Summary & Total:** Section header displays `FRIDAY, AUG 14, 2026` left, `TOTAL: -$142.50` right in tabular numbers.
- [ ] **2.4 Grouped Transaction Card:** Solid `#FFFFFF` flat card containing 3 transaction rows with 1.5px stroke icon badges, 2-line category/note text, and tabular amounts.
- [ ] **2.5 Outlined Secondary CTA:** `[ + Add Expense for Friday ]` button rendered in outlined secondary style.
- [ ] **2.6 Chrome Continuity:** Same Liquid Glass FAB and 4-tab bar present as in Screen 1.

---

### Phase 3: Day Detail Bottom Sheet (Screen 3)
- [ ] **3.1 Dimmed Backdrop Scrim:** Underlying Month View is dimmed with a 35% black scrim and subtle background blur.
- [ ] **3.2 Liquid Glass Sheet Container:** 28px top corners, optical refraction of underlying calendar, specular top edge, and centered drag handle.
- [ ] **3.3 Crisp Non-Blurred Header:** Date header ("Friday, August 14") and day total ("-$142.50") render crisp and flat on top of the glass surface.
- [ ] **3.4 Solid Inner List Card:** Transaction list sits inside a solid `#FFFFFF` flat card with 1px border `#E5E5EA` to preserve complete text legibility over glass.
- [ ] **3.5 Swipe Actions:** Swiping left on any row reveals flat `[ Edit ]` (gray) and `[ Delete ]` (pale red) action buttons.
- [ ] **3.6 Pinned Solid Blue CTA:** Full-width `#007AFF` button `[ + Add Expense for this Day ]` pinned above the safe area.

---

### Phase 4: Add Expense — Step 1: Amount & Parent Category (Screen 4)
- [ ] **4.1 Navigation Bar:** Flat header with `Cancel` (left), `Step 1 of 2` (center caption), and `Next` (right).
- [ ] **4.2 Large Tabular Amount Display:** Centered 48px Bold tabular numerals (`$24.50`) with interactive Date Pill selector below.
- [ ] **4.3 Parent Category Tile Row:** Horizontally scrollable row of 80×80pt rounded tiles. Selected tile (Food & Dining) displays a 2px `#007AFF` ring and pale background tint.
- [ ] **4.4 Add New Category Tile:** Trailing tile has a dashed border with `+ New` label.
- [ ] **4.5 Tactile Numeric Keypad:** Full-width flat numeric keypad with minimum 56pt touch targets and integer cent math.
- [ ] **4.6 Step Transition:** Tapping `Next` smoothly transitions to Step 2.

---

### Phase 5: Add Expense — Step 2: Sub-Category Chips & Details (Screen 5)
- [ ] **5.1 Navigation Bar:** Flat header with `< Back` (returns to Step 1), `Step 2 of 2`, and `Save`.
- [ ] **5.2 Confirmed Context Strip:** Flat summary strip showing Amount ($24.50), Parent Category (Food & Dining), and Date (Aug 14).
- [ ] **5.3 Sub-Category Chips Selection:**
  - Selected chip ("Cafes & Coffee") is filled with solid `#007AFF` and crisp white text.
  - Unselected chips have 1px hairline borders.
  - Dashed `+ New Sub-category` chip present at end of row.
- [ ] **5.4 Collapsed Optional Details:** Grouped card containing text note field, photo receipt attachment row, and recurring toggle.
- [ ] **5.5 Save Action Execution:** Tapping `Save Expense` converts `$24.50` to `2450` integer cents, writes to IndexedDB, dismisses modal, and updates Calendar totals immediately.

---

### Phase 6: Recurring Bill Detail Sheet (Screen 6)
- [ ] **6.1 Trigger & Dimmed Scrim:** Opens upon tapping the scheduled bill badge (Aug 05) on the calendar; background dimmed with 35% black scrim.
- [ ] **6.2 Liquid Glass Material:** Compact sheet height (~50% viewport) with full Liquid Glass refraction, 28px top corners, and drag handle.
- [ ] **6.3 Bill Header Presentation:** Centered housing icon badge, bill title ("Fiber Internet Subscription"), and large tabular amount (`$79.99`).
- [ ] **6.4 Metadata Card (Flat on Glass):** Status pill ("Upcoming"), recurrence frequency ("Monthly on the 5th"), and linked payment method.
- [ ] **6.5 Action Buttons:**
  - Primary solid blue `[ Mark as Paid ]` button.
  - Secondary outlined `[ Reschedule Bill ]` button.
  - Quiet text link `Delete this recurring bill` in pale red/gray.

---

### Phase 7: Category Manager — List View (Screen 7)
- [ ] **7.1 Navigation Header:** Flat header with "Categories" title, Tree View toggle icon (leads to Screen 8), and `+` button (leads to Screen 9).
- [ ] **7.2 Search Bar:** Full-width iOS-style search input with glass-clear icon.
- [ ] **7.3 Parent Category Grouped Cards:** Flat `#FFFFFF` cards with icon badge, name, sub-category count, budget status, and progress bar.
- [ ] **7.4 First Card Expanded State:** "Food & Dining" is expanded showing 4 indented sub-category rows with progress bars and budget rollups.
- [ ] **7.5 Over-Budget Visual Alert:** "Cafes & Coffee" row clearly displays over-budget status ($65 spent vs $50 cap) with a pale coral red bar.
- [ ] **7.6 Tab Bar State:** Liquid Glass tab bar present with "Categories" active in `#007AFF`.

---

### Phase 8: Category Tree Graph — Spatial Canvas & Edit Sheet (Screen 8)
- [ ] **8.1 Material Boundary Clarity:** Tree canvas and all nodes are 100% flat (zero blur/glass); the node-edit bottom sheet is 100% Liquid Glass.
- [ ] **8.2 Canvas Controls:** Subtitle displaying `6 categories · 22 sub-categories` with zoom controls (`- / +`).
- [ ] **8.3 Row 1: Parent Category Nodes:** Flat rounded cards (96×60pt) with icon badge, name, and total budget rollup.
- [ ] **8.4 Orthogonal Connector Splines:** Clean 1.5px gray connecting lines branching from parent nodes into child nodes without visual overlap.
- [ ] **8.5 Row 2: Sub-Category Nodes:** Smaller flat cards (80×46pt) with colored category dots.
- [ ] **8.6 Active Selection State:** Tapping "Cafes & Coffee" applies a 2px `#007AFF` ring, pale blue tint, and turns the connecting spline line blue.
- [ ] **8.7 Liquid Glass Edit Sheet:**
  - Refractive Liquid Glass covering ~45% screen height.
  - Breadcrumb: `Food & Dining › Cafes & Coffee`.
  - Stats: `$65.00 Spent` / `$50.00 Budget` with red overage dot.
  - Circular color swatch picker with current orange hue selected.
  - Primary button `[ ✏️ Edit Details ]` navigating to Screen 9.

---

### Phase 9: Add/Edit Category Modal (Screen 9)
- [ ] **9.1 Modal Header:** Flat nav bar with `Cancel`, `Edit Category`, and `Save`.
- [ ] **9.2 Live Icon Preview Badge:** 64×64pt circular badge updating dynamically as color and icon selections change.
- [ ] **9.3 Input Fields (Flat Card):** Category Name field and Parent Category dropdown selector.
- [ ] **9.4 Color Palette Swatches:** 6 circular color swatches with selected ring + checkmark indicator.
- [ ] **9.5 1.5px Stroke Icon Grid:** Grid of single-line icons with selected tile highlight.
- [ ] **9.6 Hare-Niemeyer Budget Rollup:** Monthly budget input validates that sub-category budget sums equal parent category cap without rounding drift.
- [ ] **9.7 Destructive Action:** Outlined red `[ 🗑️ Delete Sub-Category ]` button present in edit mode.

---

### Phase 10: Monthly Report — Overview (Screen 10)
- [ ] **10.1 Header & Month Selector:** Month selector pills (`< August 2026 >`) with client-side `[ 📤 Export ]` action button.
- [ ] **10.2 Sub-Nav Segmented Control:** `[ Overview (Active) | Categories | Trends ]`.
- [ ] **10.3 Hero Net Savings Card:** Large Net Savings Rate figure (`+34.4%`), trend indicator (`▲ +2.1%`), Total Inflow (`$5,200.00`), Total Outflow (`$3,410.00`), and proportional two-tone progress bar.
- [ ] **10.4 2-Column KPI Cards:**
  - Daily Average Burn: `$110.00 / day` (vs $112.90 target).
  - Peak Spending Day: `Aug 08 ($210.00 - Dining)`.
- [ ] **10.5 Top 3 Categories Preview:** Ranked preview with direct link `View Full Category Breakdown ->` navigating to Screen 11.
- [ ] **10.6 Tab Bar State:** Liquid Glass tab bar present with "Reports" active in `#007AFF`.

---

### Phase 11: Monthly Report — Categories Donut & Drill-Down (Screen 11)
- [ ] **11.1 Sub-Nav State:** `[ Overview | ( Categories ) | Trends ]` active.
- [ ] **11.2 Interactive SVG Donut Card:** Multi-color ring with total spend (`$3,410.00`) in center; tapping "Food & Dining" pulls the segment outward by 4px.
- [ ] **11.3 Donut Legend:** Clean horizontal legend rows below the donut with category color dots and percentages.
- [ ] **11.4 Sub-Category Drill-Down Card:** Dynamic progress bars showing Groceries ($520, 61.2%), Restaurants ($210, 24.7%), Cafes ($65, 7.6%), and Delivery ($55, 6.5%).
- [ ] **11.5 Filtered Ledger Navigation:** Link `View Filtered Transactions (18) ->` navigates directly to Screen 13.
- [ ] **11.6 MoM Delta Badge:** Food & Dining displays `+8.9% ▲` in pale coral red.

---

### Phase 12: Monthly Report — Trends (Screen 12)
- [ ] **12.1 Sub-Nav State:** `[ Overview | Categories | ( Trends ) ]` active.
- [ ] **12.2 Weekday vs. Weekend Burn Card:** Proportional bars comparing Mon–Thu ($85.00/day) vs. Fri–Sun ($175.00/day) with factual insight text.
- [ ] **12.3 7-Day Velocity Bar Chart:** 7-column vertical bar chart (M–S) with average burn reference gridline ($110.00) and peak callout on Saturday (Aug 08).
- [ ] **12.4 Month-over-Month Delta Card:** Category comparisons with budget-health trend badges (Transportation `-12.8% ▼` in pale mint green).

---

### Phase 13: Filtered Transaction Ledger (Screen 13)
- [ ] **13.1 Drill-Down Navigation Bar:** Back button `< Reports`, Title `Transactions`, and Filter trigger icon.
- [ ] **13.2 Active Filter Chips:** Dismissible chips `[ (x) Food & Dining ]` and `[ (x) August 2026 ]` with summary line (`18 Records · $850.00`).
- [ ] **13.3 Sticky Date Headers:** Date-grouped sections (Friday, Aug 14 / Saturday, Aug 08 / Tuesday, Aug 04) in iOS Mail style.
- [ ] **13.4 Transaction Rows:** Consistent 3-element row anatomy with tabular amounts.
- [ ] **13.5 Tab Bar Visibility:** Bottom tab bar is **hidden** on this sub-screen to maximize vertical scrolling space.

---

### Phase 14: Settings Home (Screen 14)
- [ ] **14.1 Header Title:** Large static title "Settings" (28px Semibold).
- [ ] **14.2 Vault Status Card:** Data summary card showing `100% Offline Vault`, `342 Transactions`, `22 Categories`, and `IndexedDB` badge.
- [ ] **14.3 Grouped Sections:** iOS Settings-style grouped cards with colored 1.5px stroke icon badges:
  - **Appearance:** Theme Selector (leads to Screen 15), Liquid Glass Navigation toggle.
  - **Data & Backup:** Backup & Restore (leads to Screen 16), Export PDF/CSV.
  - **Preferences:** Primary Currency, Start of Week, Privacy Shield toggle.
- [ ] **14.4 Tab Bar State:** Liquid Glass tab bar present with "Settings" active in `#007AFF`.

---

### Phase 15: Theme Picker Sub-Screen (Screen 15)
- [ ] **15.1 Navigation Bar:** `< Settings` back button, Title `Theme`, and no save button (instant apply).
- [ ] **15.2 Miniature Calendar Previews:** Two accurate miniature UI cards:
  - *Light Mode:* `#F2F2F7` background, `#FFFFFF` cards, `#007AFF` accent, white glass bar.
  - *Dark Mode:* `#0A0A0A` background, `#1C1C1E` cards, `#0A84FF` accent, dark glass bar.
- [ ] **15.3 Selection Ring:** Active theme displays a 2px `#007AFF` border ring and checkmark badge.
- [ ] **15.4 Accessibility Card:** Toggles for "Match iOS System Appearance" and "Reduce Transparency".
- [ ] **15.5 Tab Bar Visibility:** Tab bar is **hidden** on this sub-screen.

---

### Phase 16: Backup & Restore Sub-Screen (Screen 16)
- [ ] **16.1 Navigation Bar:** `< Settings` back button and Title `Backup & Restore`.
- [ ] **16.2 Vault Status Hero Card:** Green checkmark-shield icon confirming `navigator.storage.persist()` active with timestamp of last snapshot.
- [ ] **16.3 Backup Action Rows:** One-tap rows for `Download Encrypted Backup (.json)` and `Export All Transactions as CSV`.
- [ ] **16.4 Schema-Validated Restore:** `Restore from Backup File (.json)` row with helper caption confirming schema validation before database replacement.
- [ ] **16.5 Tab Bar Visibility:** Tab bar is **hidden** on this sub-screen.

---

## 4. Technical Invariants & Performance Verification Checklist

| Audit Category | Specification Standard | Pass / Fail Validation Criteria |
| :--- | :--- | :--- |
| **Integer Cents Precision** | All monetary values stored strictly as integer cents in IndexedDB. | Inspect Dexie DB: `$24.50` must be stored as `2450`. No floating-point values in database storage. |
| **UUIDv4 Primary Keys** | All entity IDs use valid UUIDv4 strings. | Regex validation: `^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`. |
| **Hare-Niemeyer Remainder Allocation** | Sub-category budget allocations must sum exactly to parent budget. | Sum of sub-category caps must equal parent cap with zero 1-cent rounding drift. |
| **Offline Resilience** | 100% operational with zero network connectivity. | Toggle offline in DevTools $\rightarrow$ Expense logging, tree management, chart rendering, and PDF/CSV export work without errors. |
| **60fps Animation Budget** | Zero GPU repainting jank during bottom sheet dragging or calendar swiping. | DevTools Performance Trace: Frame rate remains $\ge 58\text{ fps}$; `contain: paint` active on scrolling surfaces. |
| **Client-Side Exporting** | PDF and CSV generated entirely in-browser. | Clicking Export generates files via `jspdf` / `papaparse` with zero external API calls. |
| **WCAG 2.1 AA Contrast** | Minimum 4.5:1 contrast ratio on all text against background cards. | Chrome DevTools Lighthouse audit passes with $100\%$ accessibility score. |

---

## 5. Prompt for AI Agents Executing Audits

When tasked with auditing or verifying the AuraSpend application, AI agents must execute using the following strict instructions:

```text
You are an expert QA and UI/UX Verification Agent. Your objective is to thoroughly audit the AuraSpend codebase against UI_DESIGN_SPEC.md (v3.0), UI_VERIFICATION_CHECKLIST.md (v3.0), and TECH_STACK_SPEC.md.

For every screen and feature:
1. Verify the Two-Material System: Confirm that flat data cards never borrow glass/blur, and Liquid Glass is restricted strictly to the bottom tab bar, FAB, and overlay bottom sheets.
2. Validate the 16-Screen Journey: Check that navigation triggers, modal transitions, and sub-screens follow the real first-open user flow.
3. Validate Mathematical Invariants: Ensure all database values are stored as Integer Cents, budget distributions use Hare-Niemeyer Largest Remainder logic, and tabular numerals align digits.
4. Verify Offline Resilience: Ensure all features (Dexie IndexedDB, CSV/PDF export, theme switching) function without network requests.
5. Report any visual discrepancies, contrast failures, or missing UI elements with exact file paths and line numbers.
```
