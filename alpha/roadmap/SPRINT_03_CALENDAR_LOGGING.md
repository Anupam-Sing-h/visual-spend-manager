# Sprint 03 — Calendar Hub, Heatmap & 2-Tap Quick-Log

**Status:** ✔ complete (see `reports/SPRINT_03_REPORT.md`)  
**Phase:** 1 · **Depends on:** Sprint 02 complete · **Tickets:** 13 · **Screens:** 1–6

**Session context to load:** master protocol · `@alpha/PRD.md` (§6.1, §7.1–7.5) · `@alpha/TECH_STACK.md` (§8.4 scorer, §11 tree, §13 haptics ladder) · `@design/UI_DESIGN_SPEC.md`  
**Stitch context:** `../../stitch/screens/4a646ec94c074df98f8bfdb5ba361aeb_calendar_home_month_view.html` · `8e84c5052db54a18aeff09512da7636a_calendar_home_week_view.html` · `388bbefb54f2404a82f339ffabe21f58_day_detail_sheet.html` · `567992ee0bd344dfb8908f518f834e4c_add_expense_amount_category.html` · `b2bfa192258149ea91c8903738dff34d_add_expense_details.html` · `b621b8e09f36433fa9749fcabc0d3512_recurring_bill_details.html`

### 🚀 Quick Launch (paste into a fresh AI chat)

```text
You are implementing Sprint 03 of AuraSpend v4.0-alpha.
Work order: @alpha/roadmap/SPRINT_03_CALENDAR_LOGGING.md  (this file)
Priority: this file → @alpha/TECH_STACK.md (§8.4 scorer, §11 tree, §13 haptics ladder)
        → @alpha/PRD.md (§7.1–7.5) → @alpha/DEVOPS.md → @design/UI_DESIGN_SPEC.md
Stitch context: six screen HTMLs listed above — visual acceptance criteria.
Preflight: Sprint 02 complete — repository contracts (CRUD, daily summary,
           leaf scorer, matrix hook) live and tested.
BUDGET WATCH: calendar baseline is 159.31 KB of the 180 KB cap — lazy-load
           drawers (I21) from the first component. A size-limit trip is the
           gate working: optimize first, amend budget only with evidence.
This is the flagship UX sprint: the 2-Tap rule (I15) is verified on-device.
Tickets strictly S03-T01 … T13. End with the Sprint Report (per-ticket evidence).
```

---

## Sprint Objective
Turn the calendar into the product: a month grid that reads financial velocity at a glance (totals, tint bands, bill dots), a week strip, day sheets, and the frictionless 2-tap logging engine with tactile feedback — the single most important UX surface of AuraSpend.

## Prerequisites
- [ ] S02 contracts live (transactions CRUD, daily summary, leaf scorer, matrix hook).
- [ ] Shell + FAB + providers from S01.

## Ticket Tracker
| ID | Ticket | Status |
| :--- | :--- | :--- |
| S03-T01 | App store wiring & persisted view state | ✔ |
| S03-T02 | CalendarGrid + DayCell rendering | ✔ |
| S03-T03 | SpendingHeatmap tint engine | ✔ |
| S03-T04 | Month navigation header + KPI card | ✔ |
| S03-T05 | Week Strip view + mode toggle | ✔ |
| S03-T06 | Day Detail sheet | ✔ |
| S03-T07 | NumpadKeypad + capability-detected haptics hook | ✔ |
| S03-T08 | QuickLogDrawer — the 2-tap core path | ✔ |
| S03-T09 | Category grid fallback picker (breadcrumb ≤ depth 2) | ✔ |
| S03-T10 | Expense Details step + receipt attach | ✔ |
| S03-T11 | Edit / delete with undo toast | ✔ |
| S03-T12 | Bill definitions store (schema v2 evolution) | ✔ |
| S03-T13 | Bill projection dots, overdue marks & Bill Detail sheet | ✔ |

---

### S03-T01 — App Store Wiring & Persisted View State
- **Depends on:** S01-T06
- **Objective:** `activeDate`, calendar mode (month/week), and drawer state live in Zustand with fine-grained selectors; selected month survives reloads.
- **Spec:** PRD FR-CAL-06; TECH §3.2 zustand rules.
- **Invariants:** I14.
- **Deliverables:** `stores/useAppStore.ts` finalized; localStorage persistence for view prefs only (never entity data).
- **Carry-over (S02):** swap `createStorageAdapter()` → `DexieRepository` and DELETE `StubRepository` + its test suite (this retires the ~48% branch-coverage gate exclusion from S02 deviation #3). Confirm I23 gates stay green and the app boots on real IndexedDB.
- **Verification:**
  - [ ] Stub retired: zero `stub`-repository references remain; storage swap point removed or trivially thin.
  - [ ] Selector test: updating `activeDate` re-renders only subscribed components (render-count assertions).
  - [ ] Reload restores last viewed month/mode (integration via storage mock).
  - [ ] No transaction arrays ever enter the store (architecture lint assertion).

### S03-T02 — CalendarGrid + DayCell
- **Depends on:** S03-T01, S02-T13
- **Objective:** Screen 1's grid: 31+ context cells, today highlight, muted out-month days still tappable to their true date.
- **Spec:** PRD FR-CAL-01/02; stitch `4a646ec9…`.
- **Invariants:** I16 tabular totals, I18 flat cells, ≥44pt targets.
- **Deliverables:** `components/calendar/CalendarGrid.tsx`, `DayCell.tsx`.
- **Verification:**
  - [ ] Renders from `useCalendarMatrix` + `useLiveDailySpend`; cell totals match repository values exactly (component integration vs seeded db).
  - [ ] Leading/trailing days render at 40% opacity but tap opens Day Detail for THEIR date (not visual position) — explicit test.
  - [ ] Today ring highlight present; empty-day zero shows calm "—" not "$0.00" (formatting rule documented).
  - [ ] Frame budget: mounting a full month triggers no long task >50 ms (Playwright trace).

### S03-T03 — SpendingHeatmap Tint Engine
- **Depends on:** S03-T02
- **Objective:** Exact five-band velocity tints per PRD formula against effective daily cap.
- **Spec:** PRD FR-CAL-03 (`D = dailyBurnCapCents ?? totalBudget ÷ daysInMonth`); bands neutral/tint-1/tint-2/tint-3/coral.
- **Invariants:** I01 (band math in cents), I18.
- **Deliverables:** pure `resolveHeatBand(spentCents, capCents)` util + CSS token classes per theme.
- **Verification:**
  - [ ] Boundary table tests: 0 / exactly-25% / 25%+1¢ / 50% / 100% / 100%+1¢ map to correct bands (off-by-one proof).
  - [ ] Bands verified across all four themes visually (fixture screenshots) using flat tokens only.
  - [ ] Cap fallback math proven when `dailyBurnCapCents` absent (unit).
  - [ ] Band resolution memoized per (month, cap) — recomputes once per dataset change, not per cell render.

### S03-T04 — Month Navigation Header + KPI Card
- **Depends on:** S03-T02
- **Objective:** Instant month switching and the Spent/Remaining/Projected card with status accents.
- **Spec:** PRD FR-CAL-05/06; stitch header region.
- **Invariants:** I16, I07 (client-side date formatting only).
- **Deliverables:** `MonthHeader.tsx`, `KpiCard.tsx`; projection helper `projectEom(spent, daysElapsed, daysInMonth)` as tested pure fn.
- **Verification:**
  - [ ] Projection math golden tests incl. day-1 edge (whole month ahead) and last-day (≈spent itself).
  - [ ] Amber accent at ≥75% projected usage, coral at ≥100% (boundary tests on class assignment).
  - [ ] Month switch perceived <100 ms (pre-warmed queries; measured via trace), swipe AND chevron both work.
  - [ ] All KPI figures reconcile with Reports overview numbers later (shared selector noted for S05 reuse).

### S03-T05 — Week Strip View + Mode Toggle
- **Depends on:** S03-T02
- **Objective:** Screen 2 horizontal week selector synced with month state + chronological timeline list.
- **Spec:** PRD §7.2 FR-WEEK-01..03; stitch `8e84c505…`.
- **Deliverables:** `WeekStrip.tsx`, timeline cards, month⇄week toggle persisted (S03-T01 store).
- **Verification:**
  - [ ] Selecting a week day updates timeline + keeps two-way sync when returning to month view (state round-trip tests).
  - [ ] Timeline ordered chronologically w/ category icon/color badge, note preview, time; empty day placeholder per FR-WEEK-03.
  - [ ] Day-total badges match daily summary exactly; toggle remembers choice across reload.

### S03-T06 — Day Detail Sheet
- **Depends on:** S03-T02
- **Objective:** Bottom sheet with grouped-by-category breakdown and quick-log prefill entry point.
- **Spec:** PRD FR-DAY-01..03; stitch `388bbefb…`; vaul patterns.
- **Invariants:** I14 (no route change), I18 glass sheet + flat rows, a11y focus trap.
- **Deliverables:** `drawers/DayDetailDrawer.tsx`; subtotal-per-group logic shared util (reused by ledger S05).
- **Verification:**
  - [ ] Group subtotals sum EXACTLY to header pill total (integer assert on fixtures incl. income rows separated).
  - [ ] Drag-dismiss + Escape close; focus returns to originating cell (a11y test).
  - [ ] "Log on this Day" opens QuickLog prefilled to that date (flow test).
  - [ ] Sheet content reactive: deleting an item from within updates groups live.

### S03-T07 — NumpadKeypad + Haptics Hook
- **Depends on:** S01-T06
- **Objective:** Custom 12-key input with hard input constraints and the three-tier feedback ladder.
- **Spec:** PRD FR-LOG-01; TECH §13 ladder table (Tier 1 Android-only vibration patterns 8/16/[10,30], Tier 2 springs always, Tier 3 optional audio OFF).
- **Invariants:** I17, I15 support cast, I12 (no haptic lib).
- **Deliverables:** `drawers/NumpadKeypad.tsx`, `hooks/useHapticFeedback.ts` exposing `{tap, commit, error}` respecting master toggle.
- **Verification:**
  - [ ] Input machine tests: max 9 integer digits, max 2 decimals, double-zero guards, backspace semantics — invalid presses ignored not truncated silently.
  - [ ] Display string NEVER passes through float parse (assert calls go straight to money util at submit).
  - [ ] Feature-detect unit tests with mocked navigators: iOS-like env ⇒ vibrate never called, springs still applied; Android ⇒ pattern fired; master toggle OFF kills all tiers.
  - [ ] Keys ≥48pt; audio tier absent unless explicitly enabled in settings (default OFF proven).

### S03-T08 — QuickLogDrawer — The 2-Tap Core Path
- **Depends on:** S03-T07, S02-T09/T12
- **Objective:** THE flagship flow: amount → top-6 chip = saved. Optimistic write, instant feedback.
- **Spec:** PRD FR-LOG-02/06, success metric <3 s; TECH §8.4 chips source.
- **Invariants:** I15, I20, I16.
- **Deliverables:** `drawers/QuickLogDrawer.tsx`, `SmartLeafChips.tsx`; save pipeline calling repository then feedback.
- **Verification:**
  - [ ] E2E-style component test: open FAB → type 450 → tap "Coffee" chip ⇒ row persisted w/ correct cents/category/date=today; total UI time budget asserted (<400 ms post-tap optimistic paint).
  - [ ] Chips re-rank after save (scorer recompute observable; just-used item surfaces).
  - [ ] Empty-history cold start shows sensible default chips or curated starter set (documented behavior).
  - [ ] Offline simulation: airplane-mode context save succeeds identically (I20 proof).
  - [ ] Median 2-tap timing logged in sprint report from manual device run (success metric evidence).

### S03-T09 — Category Grid Fallback Picker
- **Depends on:** S03-T08
- **Objective:** Full taxonomy browsing inside the log flow with breadcrumb, capped at depth 2.
- **Spec:** PRD FR-LOG-03.
- **Deliverables:** picker segment within QuickLogDrawer consuming live tree; breadcrumb trail; leaf selection completes save like chips do.
- **Verification:**
  - [ ] Navigation Parent→Sub→save = 3 taps max documented; depth-3 impossible (UI hides deeper options even if data contained them — defensive test).
  - [ ] Archived categories invisible; empty parents show disabled states.
  - [ ] Breadcrumb back-tracking preserves previously entered amount (state retention test).

### S03-T10 — Details Step + Receipt Attach
- **Depends on:** S03-T08, S02-T07
- **Objective:** Optional metadata expansion without slowing the fast path.
- **Spec:** PRD FR-LOG-04; Screen 5 stitch `b2bfa192…`.
- **Deliverables:** expandable details section: date override picker, note field (≤500), tag pills (≤5), recurrence segmented control, photo attach → Blob intake guards.
- **Verification:**
  - [ ] Constraint validation messages exact-boundary tested (500/501 note chars, 5th/6th tag).
  - [ ] Photo >5 MB or wrong mime rejected with friendly error BEFORE any write (intake test); accepted image stored as Blob row and thumbnail renders from object URL (revoked properly — leak check).
  - [ ] Date override writes transaction to chosen date and calendar reflects it after close.
  - [ ] Fast path untouched: skipping details adds zero extra required taps.

### S03-T11 — Edit / Delete with Undo
- **Depends on:** S03-T08
- **Objective:** Full correction loop: edit any tx via sheet; delete = tombstone + 5 s undo toast.
- **Spec:** PRD FR-LOG-05, FR-X-04.
- **Deliverables:** edit sheet (reuses T10 fields), delete action + Sonner undo wired to repository resurrect (S02-T04).
- **Verification:**
  - [ ] Undo within window fully restores prior field state (incl. tags/receipt link) — integration test.
  - [ ] Undo expiry leaves tombstone; reports/heatmaps exclude deleted row immediately (live query assertion).
  - [ ] Edit round-trip preserves untouched fields; amount edit re-validates constraints.
  - [ ] Rapid delete+edit race handled (last-intent-wins documented + tested).

### S03-T12 — Bill Definitions Store (Schema Evolution v2)
- **Depends on:** S02-T03..T05
- **Objective:** Introduce first FORWARD-ONLY schema migration: `bills` store for recurring definitions (title, icon, amountCents, frequency, nextDueDate, autoLog, isActive) — exercising Invariant I04 process correctly.
- **Spec:** PRD FR-BILL-01..03 data needs; TECH §6 notes + §23 amendment protocol; invariant I04.
- **Invariants:** I04 (version(2) additive block ONLY), ADR discipline.
- **Deliverables:** Dexie `this.version(2)` adding `bills` store; `BillDefinition` model added to models.ts; bills CRUD on repository; **TECH_STACK.md §23 amendment row appended** describing the additive schema change (documentation duty of this ticket).
- **Verification:**
  - [ ] Upgrade test: database created at version(1) with legacy-shaped fixture opens cleanly under v2 code; existing data untouched (fake-indexeddb upgrade-path test).
  - [ ] Fresh installs get v2 directly; both paths coexist in CI matrix.
  - [ ] No shipped v1 store definition string changed (diff review gate).
  - [ ] TECH_STACK §23 entry present with rationale + date; PRD unaffected (FRs already anticipated this entity).

### S03-T13 — Bill Projection Dots, Overdue & Bill Detail Sheet
- **Depends on:** S03-T12, S03-T02
- **Objective:** Future-dates visualization: dots ≤90-day horizon, `+n` overflow, overdue accents, mark-paid lifecycle.
- **Spec:** PRD FR-CAL-04, FR-BILL-01..03; Screen 6 stitch `b621b8e0…`.
- **Deliverables:** projection util `projectOccurrences(bill, rangeEnd)` (pure, tested), dot rendering in DayCell, `BillDetailDrawer.tsx` with Mark Paid (creates tx via repository, advances nextDueDate, auto-log opt-in), skip action.
- **Verification:**
  - [ ] Projection property tests: weekly/monthly/yearly frequencies land on correct dates incl. month-end clamping rule (Jan 31 monthly → Feb 28 documented behavior asserted).
  - [ ] Max 3 dots + overflow count rendered; horizon strictly ≤90 days (boundary test).
  - [ ] Mark Paid: transaction appears on due date w/ bill linkage; next occurrence advances; auto-log ON seeds subsequent cycle automatically (integration).
  - [ ] Overdue (past-due unpaid) renders accent on today/past cells until paid or skipped; skip records dismissal without creating tx.
  - [ ] Pure-function projection is timezone-naive (string-date math) — no TZ drift tests pass.

## Sprint Exit Criteria
All tickets ✔ · 2-tap median timing evidenced on-device · heatmap/KPI/bills reconciliation suite green · continuous audits #1–#3 passing on all new UI · sprint report.
