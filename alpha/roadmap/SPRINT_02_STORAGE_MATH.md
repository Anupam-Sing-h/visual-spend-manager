# Sprint 02 — Storage Engine, Dexie Database & Financial Math

**Status:** ✔ complete (see `reports/SPRINT_02_REPORT.md`)  
**Phase:** 1 · **Depends on:** Sprint 01 complete · **Tickets:** 13 · **Screens touched:** none (domain layer)  
**Advisory:** Can run in PARALLEL with Sprint 03's design exploration only after T01–T03 land; Sprints 03/04/06 hard-block on this sprint's contracts.

**Session context to load:** master protocol · `@alpha/PRD.md` (§7 FR targets, §9 model summary) · `@alpha/TECH_STACK.md` (§4 invariants, §5 models, §6 schema, §7 contract, §8 algorithms, §17 testing)  
**Stitch context:** None — pure domain layer (no visual surfaces).

### 🚀 Quick Launch (paste into a fresh AI chat)

```text
You are implementing Sprint 02 of AuraSpend v4.0-alpha.
Work order: @alpha/roadmap/SPRINT_02_STORAGE_MATH.md  (this file)
Priority: this file → @alpha/TECH_STACK.md (§4 invariants, §5 models, §6 schema,
        §7 contract, §8 algorithms, §17 testing) → @alpha/PRD.md → @alpha/DEVOPS.md
Stitch context: none — pure domain layer.
Preflight: Sprint 01 merged (tag v0.1.0), CI green.
Coverage gates (I23) enforce from your first commit — ship tests with every ticket.
Tickets strictly S02-T01 … T13. End with the Sprint Report (per-ticket evidence).
```

---

## Sprint Objective
Deliver the entire typed data spine — models, validation, Dexie schema, repository implementation, reactive seam, and the three financial-math utilities — with such rigorous automated proof that every later sprint trusts it blindly.

## Prerequisites (must verify before starting)
- [x] S01 exit criteria met (providers, toolchain, CI green).
- [x] `fake-indexeddb` installed and wired into Vitest config (S01-T01 delivered config). *(Verified during T03: the package was present but never imported — wired globally in `vitest.setup.ts`; see report deviation #1.)*

## Ticket Tracker
| ID | Ticket | Status |
| :--- | :--- | :--- |
| S02-T01 | Domain models `types/models.ts` | ✔ |
| S02-T02 | Valibot schema pack `utils/validation.ts` | ✔ |
| S02-T03 | Dexie database v1 + client singleton | ✔ |
| S02-T04 | Transaction CRUD with soft-delete tombstones | ✔ |
| S02-T05 | Category CRUD, reparent integrity & delete-guard | ✔ |
| S02-T06 | Budget configs + daily spend aggregation | ✔ |
| S02-T07 | Receipt Blob attachments | ✔ |
| S02-T08 | Settings singleton store | ✔ |
| S02-T09 | Live-query seam `services/storage/live.ts` | ✔ |
| S02-T10 | Money engine `utils/money.ts` | ✔ |
| S02-T11 | Hare-Niemeyer allocator `utils/mathAllocation.ts` | ✔ |
| S02-T12 | Leaf-shortcut scorer `utils/leafShortcuts.ts` | ✔ |
| S02-T13 | Calendar matrix generator `useCalendarMatrix` | ✔ |

---

### S02-T01 — Domain Models
- **Depends on:** S01-T01
- **Objective:** The exact TypeScript contracts from TECH §5 compile into `src/types/models.ts` — the vocabulary every other file speaks.
- **Spec:** TECH §5 verbatim (BaseEntity, CategoryNode, CategoryTreeItem, Transaction, ReceiptAttachment, MonthlyBudgetConfig, AppSettingsRecord singleton, BackupSnapshotData).
- **Invariants:** I01, I02, I13 (type-level encoding).
- **Deliverables:** `src/types/models.ts` only. **Carry-over note (S01-T06):** `ThemeMode`/`AccentColor` currently live canonically in `src/types/theme.ts` — either consolidate them into `models.ts` here or keep the split and re-export; record whichever you choose in the sprint report (both satisfy TECH §5 semantics).
- **Verification:**
  - [ ] File matches TECH §5 field-for-field (reviewer diff); zero `any`.
  - [ ] Type-level negative tests (expectTypeError helpers or ts-expect-error blocks): assigning float-typed cents comment contract documented; `AppSettingsRecord.id` literal-only.
  - [ ] `tsc --noEmit` clean project-wide.

### S02-T02 — Valibot Schema Pack
- **Depends on:** S02-T01
- **Objective:** Runtime validation for transaction/category inputs and backup snapshots (incl. legacy detection).
- **Spec:** PRD §7 constraints (note ≤500, tags ≤5, receipt mime/size) · TECH §5 snapshot shape + '3.0' legacy note.
- **Invariants:** I12 (valibot only), I23 (tests).
- **Deliverables:** `src/utils/validation.ts`: `TransactionInputSchema`, `CategoryNodeSchema`, `BackupSnapshotSchema`, `LegacySnapshotV30Schema` (discriminator on version/format fields).
- **Verification:**
  - [ ] Unit table-tests: valid/invalid cases per constraint boundary (500/501 chars, 4/5 tags, bad date format, unknown currency).
  - [ ] Snapshot schema accepts v4 envelope; rejects `'2.1'` explicitly with typed error.
  - [ ] Branch coverage ≥95% on this file.

### S02-T03 — Dexie Database v1 + Client Singleton
- **Depends on:** S02-T01
- **Objective:** IndexedDB schema exactly as specified, guarded against any server execution.
- **Spec:** TECH §6 code block (stores, compound `[date+categoryId]`, singleton guard).
- **Invariants:** I06, I04 (versioning discipline starts now).
- **Deliverables:** `src/services/storage/DexieDatabase.ts`.
- **Verification:**
  - [ ] Integration test under fake-indexeddb: DB opens, all 5 tables exist with declared indexes.
  - [ ] Calling `getDatabase()` outside browser context throws the specified error (unit test simulating non-window env).
  - [ ] Singleton identity holds across repeated calls (same instance).

### S02-T04 — Transaction CRUD with Soft-Delete Tombstones
- **Depends on:** S02-T03, S02-T01
- **Objective:** Full transaction lifecycle where deletes are reversible tombstones and every write stamps sync-ready base fields.
- **Spec:** TECH §7 transactions section; PRD FR-LOG-05 semantics.
- **Invariants:** I01, I02, I10.
- **Deliverables:** `transactions*` methods on `DexieRepository`.
- **Verification:**
  - [ ] Integration: add → get → update bumps `version` + `updatedAt`; soft delete sets `isDeleted` w/o removing row; `hardDelete:true` purges.
  - [ ] Undo path: resurrect tombstoned row restores prior state (fields intact).
  - [ ] New ids are valid UUIDv4 from crypto.randomUUID (format assert); amounts stored as provided integers (reject-float test via schema integration).
  - [ ] Queries by date and month return correct slices incl. tombstone exclusion.

### S02-T05 — Category CRUD, Reparent Integrity & Delete-Guard
- **Depends on:** S02-T03
- **Objective:** Tree-safe category operations: cycles impossible, ordering stable, referenced nodes undeletable.
- **Spec:** TECH §7 category section; PRD FR-CAT-01..04.
- **Invariants:** I10, I04.
- **Deliverables:** `categories*` + `reparentCategoryNode` + `deleteCategoryNode` implementations.
- **Verification:**
  - [ ] Reparent A→descendant(A) rejected with typed cycle error (property: graph stays acyclic after 200 random ops).
  - [ ] Reparent reindexes sibling `orderIndex` densely (0..n-1, no gaps/dupes).
  - [ ] Delete blocked while referencing transactions exist (typed error naming blocker count); succeeds after reassignment.
  - [ ] Archive toggles flag without affecting query results of historical months.

### S02-T06 — Budget Configs + Daily Spend Aggregation
- **Depends on:** S02-T04
- **Objective:** Monthly budget records plus the O(index) daily totals map powering heatmap/KPI/gauges everywhere.
- **Spec:** TECH §7 budgets/analytics; PRD FR-CAL-03/05 consumers.
- **Invariants:** I01.
- **Deliverables:** `getBudgetForMonth`, `setMonthlyBudget` (upsert semantics), `getDailySpendSummary`.
- **Verification:**
  - [ ] Summary equals manual fold of seeded transactions across month boundaries (property test vs naive reduce on 500 randomized txs).
  - [ ] Income rows excluded from spend sums; tombstones excluded; timezone-naive string dates respected (no Date parsing drift).
  - [ ] Upsert keeps single row per `monthYear`.

### S02-T07 — Receipt Blob Attachments
- **Depends on:** S02-T04
- **Objective:** Binary-native receipt storage with intake guards.
- **Spec:** TECH §7 receipts; PRD FR-LOG-04 (mime whitelist jpeg/png/webp/heic, ≤5 MB); model `ReceiptAttachment`.
- **Invariants:** I13.
- **Deliverables:** `attachReceipt/getReceipt/deleteReceipt`; auto-cleanup hook when owning tx hard-deleted.
- **Verification:**
  - [ ] Round-trip: attach 1 MB fake Blob → byteSize/mime/type preserved → blob identical (hash compare).
  - [ ] Intake rejects >5 MB and disallowed mimes with friendly typed errors.
  - [ ] Deleting attachment nulls `Transaction.receiptId`; hard-deleting tx removes orphan blobs (integration).

### S02-T08 — Settings Singleton Store
- **Depends on:** S02-T03, S02-T01
- **Objective:** Fixed-row settings with defaults seeding and partial patch merge.
- **Spec:** TECH §6 `appSettings` table + §5 `AppSettingsRecord` ('app-settings'); PRD FR-SET defaults.
- **Invariants:** ADR-15/I04.
- **Deliverables:** `getSettings` (auto-seeds defaults on first call), `updateSettings`.
- **Verification:**
  - [ ] First read creates exactly one row with documented defaults (theme aurora-sage, USD, toggles ON except audio).
  - [ ] Patch merge preserves unspecified keys; concurrent patches don't clobber (two sequential awaits test).
  - [ ] Row id invariant: always literal `'app-settings'`.

### S02-T09 — Live-Query Seam
- **Depends on:** S02-T04..T08
- **Objective:** Reactive hooks as the ONLY reactive door between Dexie and React.
- **Spec:** TECH §7 live seam signatures; invariants I10/I11.
- **Deliverables:** `src/services/storage/live.ts` with all six `useLive*` functions.
- **Verification:**
  - [ ] renderHook test: write via repository → hook re-renders with new data without manual invalidation.
  - [ ] Cross-tab: second fake-indexeddb connection write propagates to first tab's hook (simulated dual-connection test).
  - [ ] Lint/architecture rule (or grep-based check in CI) fails if any file under `components/` imports `dexie` directly.

### S02-T10 — Money Engine
- **Depends on:** S02-T01
- **Objective:** String-safe cents parsing and locale currency formatting — the only money doorway.
- **Spec:** TECH §8.1 exact behaviors; PRD FR-LOG-01, FR-X-01.
- **Invariants:** I01, I07, I16.
- **Deliverables:** `parseAmountToCents`, `formatCents(cents, currencyCode, locale?)`.
- **Verification:**
  - [ ] 100% branch coverage (CI-enforced). Table tests: `"42"`→4200, `"42.5"`→4250, `"42.55"`→4255, `"0.05"`→5, comma decimals, >9 digits rejected, 3rd decimal rejected.
  - [ ] Property test: for all parsed values, `formatCents(parse(x))` round-trips display without float artifacts (sampled fuzz 1k cases).
  - [ ] Formatting verified for USD/EUR/GBP/INR symbol placement incl. ₹ rendering.
  - [ ] No `parseFloat`/`Number(` on user input paths (code review checklist item).

### S02-T11 — Hare-Niemeyer Allocator
- **Depends on:** S02-T01
- **Objective:** Exact-sum budget splitting util used by taxonomy UI (Sprint 04) and reports.
- **Spec:** TECH §8.2 algorithm steps; PRD FR-CAT-06.
- **Invariants:** I03, I23.
- **Deliverables:** `allocateBudget(parentCents, weights[]): Cents[]` with deterministic tie-break.
- **Verification:**
  - [ ] Property tests: 1k randomized (budget ∈ [1, 10^9], weights ∈ [1..50 nodes] incl. zeros/duplicates) ⇒ `Σ out ≡ parent` ALWAYS.
  - [ ] Determinism: same input twice ⇒ identical output arrays.
  - [ ] Canonical example from TECH §8.2 (100000c ÷ 3) yields {33334,33333,33333}.
  - [ ] Edge cases: single child, zero parent, weight sum 0 rejected. 100% branches.

### S02-T12 — Leaf-Shortcut Scorer
- **Depends on:** S02-T04, S02-T05
- **Objective:** Deterministic top-6 ranking feeding the 2-tap chips.
- **Spec:** TECH §8.4 formula; PRD FR-LOG-02.
- **Invariants:** I15, I23.
- **Deliverables:** `computeLeafShortcuts(transactions, categories, limit=6, now?)` pure function.
- **Verification:**
  - [ ] Score math verified against hand-computed fixtures (freq + recency decay e^(−h/24)).
  - [ ] Tie-break by orderIndex proven in test; archived categories excluded; non-leaves excluded.
  - [ ] Injected clock makes tests time-independent. 100% branches.

### S02-T13 — Calendar Matrix Generator
- **Depends on:** S01-T01
- **Objective:** Monday-start month matrices incl. leading/trailing context days for any year.
- **Spec:** PRD FR-CAL-01; TECH §3.3 (date-fns v4).
- **Deliverables:** `useCalendarMatrix(yearMonth)` returning weeks×7 cells `{isoDate, inMonth, isToday}`; pure helper exported for tests.
- **Verification:**
  - [ ] Golden tests: Feb 2026 (28d, Sun-start quirks), Feb 2028 leap, Dec→Jan boundaries, 31-day months.
  - [ ] Always exactly ceil-to-week rows × 7 columns; `isToday` correct under injected clock.
  - [ ] Memoization identity test: same inputs ⇒ same array reference (render-perf guarantee for 31-cell grids).

## Sprint Exit Criteria
All tickets ✔ · coverage gates (I23) enforced in CI and passing · architecture import-rule active · full suite + build green · sprint report with evidence.
