# Sprint 03 — Calendar Hub, Spending Heatmap & 2-Tap Quick-Log Engine

**Sprint Goal:** Implement the core Calendar Hub (Month & Week Views), the dynamic spending velocity heatmap, the `Vaul` gesture-based Day Detail Sheet, the 2-Tap Quick-Log numeric keypad drawer with leaf-shortcut indexing, the optional Add Expense details sheet, and the Recurring Bill Details modal.

**Target Screens & Local Prototypes:**
- **Screen 1: Calendar Home — Month View** ([`stitch/screens/4a646ec94c074df98f8bfdb5ba361aeb_calendar_home_month_view.html`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/screens/4a646ec94c074df98f8bfdb5ba361aeb_calendar_home_month_view.html))
- **Screen 2: Calendar Home — Week View** ([`stitch/screens/8e84c5052db54a18aeff09512da7636a_calendar_home_week_view.html`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/screens/8e84c5052db54a18aeff09512da7636a_calendar_home_week_view.html))
- **Screen 3: Day Detail Bottom Sheet** ([`stitch/screens/388bbefb54f2404a82f339ffabe21f58_day_detail_sheet.html`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/screens/388bbefb54f2404a82f339ffabe21f58_day_detail_sheet.html))
- **Screen 4: Add Expense — Amount & Category** ([`stitch/screens/567992ee0bd344dfb8908f518f834e4c_add_expense_amount_category.html`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/screens/567992ee0bd344dfb8908f518f834e4c_add_expense_amount_category.html))
- **Screen 5: Add Expense — Details** ([`stitch/screens/b2bfa192258149ea91c8903738dff34d_add_expense_details.html`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/screens/b2bfa192258149ea91c8903738dff34d_add_expense_details.html))
- **Screen 6: Recurring Bill Details** ([`stitch/screens/b621b8e09f36433fa9749fcabc0d3512_recurring_bill_details.html`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/screens/b621b8e09f36433fa9749fcabc0d3512_recurring_bill_details.html))

---

## 1. Stories & Ticket Breakdown

### Story 3.1: Calendar Matrix Generator & Month/Week Views
*Objective:* Construct the 7-column calendar matrix with date-fns v4 and render Month and Week views with spending velocity heatmap backgrounds.

#### Ticket 3.1.1: Calendar Matrix Hook (`useCalendarMatrix`)
* **Target Files:** `src/hooks/useCalendarMatrix.ts`
* **Implementation Steps:**
  1. Use `date-fns` v4 (`startOfMonth`, `endOfMonth`, `startOfWeek`, `endOfWeek`, `eachDayOfInterval`, `format`, `isSameMonth`, `isToday`).
  2. Compute 7-column day matrix accounting for user's `weekStartsOn` preference (Monday default).
  3. Aggregate daily spend sums in integer cents directly mapped to date keys (`YYYY-MM-DD`).

#### Ticket 3.1.2: Screen 1 — Calendar Home: Month View
* **Target Files:** `src/app/(shell)/page.tsx`, `src/components/calendar/CalendarGrid.tsx`, `src/components/calendar/DayCell.tsx`, `src/components/calendar/WeeklyBudgetCard.tsx`
* **References:** [`UI_DESIGN_SPEC.md` §6 Screen 1](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L180-L226)
* **Implementation Steps:**
  1. Render static header: "August 2026" (28px Semibold), search and settings trigger icons.
  2. Render Segmented Control `[ Month (Active) | Week ]`.
  3. Render Weekly Budget Card showing progress bar ($485.00 / $750.00, 64% used).
  4. Render 7-column grid with 44×44pt cells:
     - Heatmap tints: Pale Mint (`<$60`), Pale Amber (`$60–$150`), Pale Coral (`>$150`).
     - Today's date marker (Aug 14): Solid accent blue `#007AFF` ring.
     - Scheduled Bill badge: Hollow dotted marker (Aug 05).
  5. Tapping any cell opens the **Day Detail Sheet (Screen 3)**.

#### Ticket 3.1.3: Screen 2 — Calendar Home: Week View
* **Target Files:** `src/components/calendar/CalendarWeekView.tsx`, `src/components/calendar/WeekDayStrip.tsx`, `src/components/calendar/WeekDayTimeline.tsx`
* **References:** [`UI_DESIGN_SPEC.md` §6 Screen 2](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L228-L270)
* **Implementation Steps:**
  1. Build 7-day horizontal strip (44×64pt cards) showing date numbers and daily totals.
  2. Render chronological grouped transaction cards for selected day (e.g., Friday, Aug 14: -$142.50) with 1.5px stroke icons, category name, timestamp, and tabular amounts.
  3. Add secondary CTA `[ + Add Expense for Friday ]`.

---

### Story 3.2: Native Touch Day Detail Sheet & Swipable Rows
*Objective:* Implement the gesture-driven bottom sheet displaying date transactions with swipe-to-delete/edit actions.

#### Ticket 3.2.1: Screen 3 — Day Detail Bottom Sheet
* **Target Files:** `src/components/drawers/DayDetailDrawer.tsx`, `src/components/common/SwipeableTransactionRow.tsx`
* **References:** [`UI_DESIGN_SPEC.md` §6 Screen 3](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L271-L307)
* **Implementation Steps:**
  1. Use `vaul` drawer with `28px` top corner radius, specular top highlight, and 35% black dimmed scrim.
  2. Host list inside a solid `#FFFFFF` (`#1C1C1E` in dark mode) flat card with 1px border.
  3. Implement swipe-to-reveal `[ Edit ]` (gray) and `[ Delete ]` (pale red) actions.
  4. Pin full-width `#007AFF` button `[ + Add Expense for this Day ]`.

---

### Story 3.3: 2-Tap Quick-Log Numeric Keypad & Details Flow
*Objective:* Deliver the `<3 second` expense logging engine with top 6 leaf shortcuts, custom haptic keypad, and metadata entry.

#### Ticket 3.3.1: Leaf Shortcut Indexer Hook (`useLeafShortcuts`)
* **Target Files:** `src/hooks/useLeafShortcuts.ts`
* **References:** [`NEXTJS_ARCHITECTURE_SPEC.md` §3 Invariant 12](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L149-L151)
* **Implementation Steps:**
  1. Query transactions in IndexedDB to compute the top 6 most frequently used leaf category nodes.
  2. Expose leaf nodes as instant 1-tap chips in the quick-log drawer.

#### Ticket 3.3.2: Screen 4 — Add Expense: Step 1 (Amount & Category Keypad)
* **Target Files:** `src/components/drawers/QuickLogDrawer.tsx`, `src/components/common/HapticKeypad.tsx`
* **References:** [`UI_DESIGN_SPEC.md` §6 Screen 4](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L308-L345)
* **Implementation Steps:**
  1. Render 48px Bold tabular currency display (`$0.00`).
  2. Implement 12-key tactile numeric keypad (min 56pt touch height) with `navigator.vibrate(10)` feedback.
  3. Render dynamic leaf shortcut chips (Coffee, Groceries, Dining, Transit, etc.).
  4. Render parent category horizontal selector tiles (80×80pt).
  5. Tapping a leaf shortcut logs the expense instantly in **2 taps** (Amount -> Shortcut Chip -> Auto-commit). Tapping `Next` opens Step 2.

#### Ticket 3.3.3: Screen 5 — Add Expense: Step 2 (Sub-Category Chips & Details)
* **Target Files:** `src/components/drawers/AddExpenseDetailsSheet.tsx`
* **References:** [`UI_DESIGN_SPEC.md` §6 Screen 5](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L347-L380)
* **Implementation Steps:**
  1. Confirmed context strip: Amount (`$24.50`), Parent (`Food & Dining`), Date (`Aug 14, 2026`).
  2. Sub-category pill selector chips (Solid `#007AFF` for active selection).
  3. Form fields for optional notes, receipt photo upload, and recurring frequency toggle.
  4. `Save Expense` button writes to Dexie IndexedDB as integer cents and triggers sonner toast.

---

### Story 3.4: Recurring Bill Detail Modal
*Objective:* Enable tracking and auto-logging for upcoming fixed commitments.

#### Ticket 3.4.1: Screen 6 — Recurring Bill Details Sheet
* **Target Files:** `src/components/drawers/BillDetailDrawer.tsx`
* **References:** [`UI_DESIGN_SPEC.md` §6 Screen 6](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L382-L415)
* **Implementation Steps:**
  1. Modal sheet triggered when tapping a bill marker on the calendar.
  2. Display merchant icon, bill title ("Fiber Internet Subscription"), tabular amount ($79.99), due date.
  3. Actions: `[ Mark as Paid ]` (solid blue - automatically generates transaction in Dexie), `[ Reschedule Bill ]`, and `Delete this recurring bill`.

---

## 2. Sprint Acceptance Checklist
- [ ] Tapping between `Month` and `Week` views animates smoothly via Framer Motion without UI jumps.
- [ ] Calendar heatmap colors accurately reflect the spend velocity thresholds: Mint (`<$60`), Amber (`$60–$150`), Coral (`>$150`).
- [ ] 2-Tap quick logging logs an expense to Dexie in `<3 seconds` and updates calendar totals in real time.
- [ ] All touch buttons meet minimum `44×44pt` dimensions.
- [ ] All currency values format in tabular numerals (`tnum`).

---

## 3. Ready-to-Use Prompt for Next AI Chat Session

```text
You are an expert Next.js, Framer Motion, and Vaul touch drawer specialist executing Sprint 03 for AuraSpend.
Please implement Sprint 03 following the exact specifications in:
- @roadmap/SPRINT_03_CALENDAR_LOGGING_FLOW.md
- @UI_DESIGN_SPEC.md (Screens 1, 2, 3, 4, 5, 6)
- @NEXTJS_ARCHITECTURE_SPEC.md

Implement all components, hooks (useCalendarMatrix, useLeafShortcuts), and touch drawers for the Calendar Month View, Week View, Day Detail Sheet, 2-Tap Quick Log Keypad, Add Expense Details Sheet, and Recurring Bill Details Modal.
```
