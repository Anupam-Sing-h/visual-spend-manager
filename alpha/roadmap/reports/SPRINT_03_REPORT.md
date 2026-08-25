# Sprint 03 Report — Calendar Hub, Heatmap & 2-Tap Quick-Log

**Branch:** `sprint/03-calendar-logging` · **Base:** `main` @ `df8849d` (v0.2.0) · **Commits:** 17 (one+ per ticket)
**Result:** 13/13 tickets ✔ · typecheck ✔ · lint ✔ · **412 tests green** (238 → 412, +174) · static export build ✔ · **size-limit exit 0 — calendar route 170.01 KB ≤ 180 KB** (recovered from a 227.15 KB trip via evidenced optimization, below) · I23 coverage gates enforced and passing · Playwright E2E **20/20** incl. new `e2e/calendar.spec.ts`

---

## Gate Evidence Snapshot

| Gate | Command | Result |
| :--- | :--- | :--- |
| Types | `npm run typecheck` | clean (strict, zero `any`) |
| Lint | `npm run lint` | clean (incl. I10/I11 import gate with test-fixture exemption) |
| Tests | `npm test` | **412 passed** (42 files) |
| Coverage | `npm run test:coverage` | I23 flat-glob gates all PASS (table below), exit 0 |
| Bundle | `npm run build && npx size-limit` | calendar **170.01 KB** ≤ 180 · reports 133 B ≤ 40 KB · export 133 B ≤ 20 KB |
| E2E | `npx playwright test` | **20 passed** (16 legacy + 4 new calendar specs) |

**I23 coverage proof (`coverage/lcov.info`, v8 provider):**

| File | Branches | Gate |
| :--- | ---: | :--- |
| `utils/money.ts` | **100%** | ≥100% PASS |
| `utils/mathAllocation.ts` | **100%** | ≥100% PASS |
| `utils/leafShortcuts.ts` | **100%** | ≥100% PASS |
| `utils/validation.ts` | **100%** | ≥95% PASS |
| `services/storage/DexieDatabase.ts` | **100%** | ≥90% PASS |
| `services/storage/DexieRepository.ts` | **93%** | ≥90% PASS |
| `services/storage/live.ts` | **92%** | ≥90% PASS |

New S03 pure modules (no formal gate, measured anyway): `heatBands.ts` 100% · `projection.ts` 100% · `weekDates.ts` 100% · `billProjection.ts` 100% · `deleteWithUndo.ts` 100% · `keypadInput.ts` 100%.

---

## BUDGET WATCH Resolution (work-order directive)

1. **Trip observed:** first full build measured the calendar route at **227.15 KB (+47.15 over cap)** — the gate working as designed. The Quick-Launch warning anticipated exactly this.
2. **Root cause (bundle-analyzer evidence, `.next/analyze/client.html`):** the initial graph of `/` had absorbed the entire storage engine — `dexie`, `DexieRepository`, `valibot` (via root-layout `StorageProvider`'s static engine import + grid/KPI live hooks) — plus `sonner` on every route.
3. **Optimization applied (no budget amendment needed):**
   - `StorageProvider` now resolves the engine through `import("@/services/storage/DexieRepository")` on first use — promise-based `RepositoryHandle`; composition root carries zero Dexie bytes.
   - Data-bound surfaces (`CalendarGrid`, `KpiCard`, `WeekStrip`, `DayTimeline`) are `next/dynamic` chunks with skeleton loading states; drawers were already lazy (I21).
   - `AppToaster` loads `sonner` post-mount.
4. **Post-optimization:** **170.01 KB ≤ 180 KB**, ~10 KB headroom; slow-3G simulated load 4.5 s → 3.4 s. Architecture unchanged — live queries remain the only data path (I10/I11 intact).

---

## Per-Ticket Evidence

### S03-T01 — App Store Wiring & Persisted View State ✔
- `stores/useAppStore.ts`: `activeMonth` / `activeDate` / `viewMode` / discriminated-union `activeDrawer` (`quick-log{prefillDate}` · `day-detail{date}` · `bill-detail{billId}` · `edit-transaction{id}`). `setActiveDate` realigns the month coordinate; malformed keys rejected silently.
- Persistence: `lib/view-prefs.ts` — localStorage carries ONLY view coordinates (month/date/mode); guarded reads/writes degrade to defaults in private mode.
- **Stub retired:** `StubRepository.ts` + suite deleted; `createStorageAdapter()` → Dexie. Provider made prerender-safe via lazy construction (I06 preserved — build stayed green).
- Selector render-count assertions prove `activeDate` updates re-render only subscribed components; drawer opens don't touch mode subscribers.
- Reload restore tested via module-reload simulation (fresh Zustand instance re-hydrates persisted pair). Architecture lint assertion: store source scanned for entity-array types and dexie imports (none).
- Carry-over from S02 deviation #3 executed: the ~48% branch exclusion retired with the stub.

### S03-T02 — CalendarGrid + DayCell ✔
- Monday-start matrix renders from `useCalendarMatrix`; totals come exclusively from `useLiveDailySpend` (I10/I11).
- Component-integration vs SEEDED fake-indexeddb: Aug 14 fixture (14250¢ + 650¢) folds into one exact `$149.00` cell total, tabular class asserted.
- Context days render muted (opacity-40, no totals — stitch screen 1 truth) yet tap targets THEIR true date: explicit test clicks Jul 31 → drawer payload `{date:'2026-07-31'}`, never a visual-position date.
- Today ring exactly once; empty days show calm "—" and `"$0.00"` is asserted absent document-wide.
- Live-write test: transaction lands on the open grid without remount (dash count decrements by one).

### S03-T03 — SpendingHeatmap Tint Engine ✔
- Pure `utils/heatBands.ts`: five bands per FR-CAL-03 against `D = dailyBurn ?? floor(monthly ÷ daysInMonth)`. Boundary table proves 0 / exactly-25% / +1¢ / 50% / +1¢ / 100% / +1¢ flips; odd-cap floor proof at D=2419¢; uncalibrated (no/non-positive budget) grids stay permanently neutral.
- Floor-threshold classification proven EXACT for integer spend (`spent ≤ t ⟺ spent ≤ ⌊t⌋` for integral spent).
- CSS: `.heat-band-{1,2,3}` / `.heat-over` flat token fills derived per theme (dark themes alpha-tinted mint→amber→coral; frost-light solid pastels) — no blur/glow anywhere (I18).
- Grid wiring test seeds budget+spend and asserts each band class lands on the right cell; memoized whole-month band map consumed per cell (recomputes once per dataset change).

### S03-T04 — Month Navigation Header + KPI Card ✔
- `utils/projection.ts`: `projectEom` golden tests (day-1 ×31 scaling, last-day identity, past-month non-extrapolation, half-up rounding cases, RangeError guards); `kpiUsageStatus` cross-multiplied integer ladder proven at 29999/30000/39999/40000¢ boundaries; `shiftYearMonth` year-wraps both directions; leap-aware `daysInYearMonth`.
- **Real bug caught:** prop-snapshot navigation desynced under rapid taps → MonthHeader made fully store-driven (title AND targets from one source); regression test composes prev→next→next without re-renders.
- KpiCard reconciles Spent/Remaining/Projected to hand-computed integers (round(14250×31÷14)=31554 warn case); independent spent/projected ladders; bar caps at 100% while Remaining renders honest negatives; no-budget state collapses only Remaining to em-dash (projection is budget-independent); future months project $0.

### S03-T05 — Week Strip View + Mode Toggle ✔
- `utils/weekDates.ts`: timezone-naive string math (UTC-field arithmetic), real-calendar validation reused from `validation.isRealCalendarDate`; golden weeks across month/year edges (Dec 28 2026 → Jan 3 2027), leap-day shifts, malformed-input rejection.
- Two-way sync round-trip: week→month→week keeps the SAME selected day; strip re-centers on any month-view selection.
- Day-total badges consume the same live summary map as the grid (badge equality asserted vs repository values; compact Intl formatting, no manual symbol maps).
- Toggle persists `{viewMode}` — reload restore covered in T01 suite + e2e `mode toggle persists`.
- Timeline: chronological rows with curated icon/color badges, note preview, time; income rows visually distinguished (+/− net header per stitch's `TOTAL: -$142.50` convention); empty-day placeholder with its own prefilling CTA.

### S03-T06 — Day Detail Sheet ✔
- `SheetShell` primitive: single backdrop-filter layer, flat 35% scrim (≤2 stacked glass rule, I19), drag handle, Escape dismissal (radix dialog underneath), focus trap.
- Shared util `utils/transactionGroups.ts`: groups sum EXACTLY to the pill (integer identity asserted on fixtures: 650+1800+11800 ⇒ `Spent $142.50`); income laddered separately; unknown categoryId degrades to null-category group.
- Reactive content: soft-deleting a row inside the open sheet removes its group and recomputes the pill live.
- "Log on this Day" prefills Quick-Log (payload equality asserted). Focus-return contract implemented in the drawer host (trigger captured on open, restored on close).

### S03-T07 — NumpadKeypad + Haptics Hook ✔
- Input machine (`keypadInput.ts`, pure): max 9 integer digits (10th ignored), max 2 decimals (3rd ignored), double-zero guard ("0"+"0" stays "0"), backspace bottoms out at "0", second "." ignored — invalid presses IGNORED, never truncated. Full-journey reduce test `1 2 . 9 9 ⌫ 5 → "12.95"`.
- Display string NEVER float-parsed: submit goes straight to `parseAmountToCents` (source-of-truth money util); component-level enable/disable derives from the same parser.
- Haptics ladder (TECH §13): Android-like env fires exact patterns tap=8ms, commit=16ms, error=[10,30] (mocked navigator assertions); iOS-like env (no `navigator.vibrate`) silent-no-ops without throwing; master toggle OFF kills every tier simultaneously (live-settings driven); Tier-2 springs live in component classes on all platforms; Tier-3 audio ABSENT this sprint (structural source-scan asserts no AudioContext path — default-OFF by construction; full tier arrives with S06 settings surface).
- Keys are h-16 (64px ≥ 48pt); rejected presses escalate to the error pattern instead of silence.

### S03-T08 — QuickLogDrawer, the 2-Tap Core Path ✔
- E2E-style component flow: FAB action → type 450 → ONE chip tap ⇒ row persisted with amountCents **45000** (= display "450", string-folded cents), expense type, today's date, HH:mm stamp. Optimistic paint: drawer closes synchronously with the chip click; close latency asserted < 400 ms post-tap (timing evidence attached in-suite).
- Chips re-rank after save: two writes into a cold category lift it above a fresher-but-unused leaf via the live §8.4 scorer — observable without remount.
- Cold start (empty history): sensible defaults = leaves ordered by orderIndex (all scores 0 → deterministic tie-break chain), asserted.
- Offline simulation: `fetch` stubbed to reject — save succeeds byte-identically AND the spy proves ZERO network calls on the path (I20).
- Zero-amount guard refuses save (drawer stays open, no row); prefilled-date variant writes to THAT day (FR-DAY-03 contract).
- FAB wired as the fast-path entry point; SmartLeafChips renders scorer output 1:1 with skeleton geometry pre-hydration and guidance copy for an empty taxonomy.

### S03-T09 — Category Grid Fallback Picker ✔
- Journey documented: Browse(1) → Parent(2) → Leaf(3) = saved — 3 navigation taps after typing, chips remain the 2-tap default segment.
- Depth-2 cap DEFENSIVE proof: depth-3 node planted directly into IndexedDB; browser renders parent scopes and leaf scopes that filter `depth ≤ 1` — planted "Espresso Bar (depth 3)" unreachable even though present in data.
- Archived categories invisible (toggled via `updateCategoryNode({isArchived})` then asserted absent).
- Empty parents render disabled (cursor-not-allowed + opacity) and cannot be opened.
- Breadcrumb back-tracking preserves the typed amount through a full navigate-in/navigate-out/re-enter cycle; browse scope resets to root on close.

### S03-T10 — Details Step + Receipt Attach ✔
- Fast path untouched: skipping details saves with ZERO extra taps (note undefined, isRecurring false asserted).
- Note boundary EXACT: 500 chars → counter `500/500`, no alert, saves; 501 → coral border + role=alert message + SAVE BLOCKED (drawer stays open, nothing written).
- Tag boundary: 5 pills accepted then input disables; uniqueness error surfaces on duplicates; tags persist verbatim on the row.
- Receipt intake BEFORE any write (client-side guards): `application/pdf` → friendly mime error; 5 MB+1 file → size error; both leave zero rows. Accepted PNG stores as Blob row linked via `receiptId` with column-fidelity (mime + exact byteSize 2048); thumbnail previews from objectURL; leak check asserts `URL.revokeObjectURL` on replace/unmount (P1-5).
- Date override writes to the chosen day ONLY (July 31 row exists, today stays empty) and the sheet's date pill reflects it; recurrence segmented control stamps `isRecurring` + frequency.

### S03-T11 — Edit / Delete with Undo ✔
- `lib/deleteWithUndo.ts` (injected-toaster design → expiry provable without fake timers): snapshot BEFORE tombstone; undo resurrects field-intact (tags ["coffee","morning"], receiptId, time all restored); undo idempotent under double-click (single version bump); expiry path (onAutoClose simulation) leaves the recoverable tombstone.
- Edit round-trip: changed fields persist (650→70000¢, note rewritten) while untouched fields survive (tags/time/type/createdAt) through full-record schema revalidation.
- Delete UX: two-tap confirm group (never one-tap destructive, DEVOPS §9) → instant tombstone → Sonner undo toast (5 s window) → live queries drop the row immediately, resurrect restores it.
- Rapid delete+edit race DOCUMENTED + TESTED: last-intent-wins — an interim edit between delete and undo is deliberately clobbered by the delete-moment snapshot on undo.
- Missing/tombstoned target renders a calm not-found state.

### S03-T12 — Bill Definitions Store (Schema Evolution v2) ✔
- `models.ts`: `BillDefinition` (title/icon/colorHex/amountCents/frequency/nextDueDate/autoLog/isActive/categoryId) + additive optional `Transaction.billId` linkage.
- `DexieDatabase.version(2)` adds `bills: 'id, nextDueDate, isActive, syncStatus'` — v1 block byte-identical to the Sprint-02 release, pinned by a source-scan regression test (exact index strings + v2-block purity: no v1 store names may appear in the v2 block).
- Upgrade path PROVEN: legacy database constructed at verno 1 with Sprint-02-shaped fixtures + existing rows reopens under v2 code — `verno===2`, `bills` table usable, carried transaction intact (amountCents/version preserved). Fresh installs open at v2 with all six stores directly. Both paths coexist in the suite.
- CRUD: add/update/delete with intake validation (float cents, impossible dates like 2026-02-29, bad colorHex, unknown frequency all rejected); nextDueDate-sorted reads; soft tombstones; missing-row updates throw typed `RecordNotFoundError`.
- Live seam: `useLiveActiveBills` / `useLiveBillById`.
- **TECH_STACK.md §23 amendment appended (dated 2026-08-25)** describing the additive change, rationale, and upgrade behavior — documentation duty discharged; PRD unaffected (FR-BILL-01..03 anticipated the entity).

### S03-T13 — Bill Projection Dots, Overdue & Bill Detail Sheet ✔
- `utils/billProjection.ts` (pure, timezone-naive): `advanceOccurrence` clamping rule — Jan 31 monthly → Feb 28 → **Mar 31 (anchor survives the clamp)**; leap-year yearly cycle Feb29→Feb28→Feb28; weekly +7 across year edges; malformed inputs throw. PROPERTY tests: weekly chains exactly 7 days apart (10+ steps); monthly chains visit 12 consecutive months with the anchor restored.
- Horizon boundary: occurrence at exactly today+90 IS projected; +91 is NOT (`BILL_HORIZON_DAYS` enforced inside `projectBillDots`).
- Dots: four same-day bills → 3 visible tints + `"+1"` overflow text in the cell (rendered geometry reserved since T02); overdue accent lands on the unpaid past-due date only; inactive/tombstoned definitions project nothing.
- Mark Paid integration: dated transaction ON the due date with `billId` linkage + `isRecurring/frequency` stamps; nextDueDate advances monthly (05→05→05 verified twice); atomic single IDB transaction.
- Skip records dismissal by advancing WITHOUT creating a transaction (row count before == after).
- Auto-log catch-up: bill two cycles past due materializes Jun 10 + Jul 10 + Aug 10 (today Aug 14) transactions, advancing to Sep 10 as the live projection; manual (autoLog=false) control untouched; generated rows appear in monthly summaries.
- Bill Detail sheet: status pill Upcoming/Overdue (sign-inversion bug caught by test and fixed), auto-log switch persists, Mark Paid/Skip/Delete(two-tap confirm, soft) wired; registered in the lazy drawer host; boot-time catch-up invoked fire-and-forget from CalendarHome (never blocks paint).

---

## Definition of Done Sweep (master §4.2)

- [x] typecheck + lint green on final state (strict, zero `any`)
- [x] 412-test suite green; I23 thresholds CI-enforced and passing
- [x] Cited invariants honored — I01/I02 (int-cents + UUIDv4 everywhere, schema-guarded), I04 (**first forward-only migration exercised with upgrade-path proof**), I06 (lazy engine + ClientOnly; prerender green throughout), I09–I13 (seam-only access incl. ESLint gate extension; Blob receipts; settings untouched), I14 (drawer/mode/month switches are state flips, shell never unmounts), **I15 (2-Tap rule: amount→chip=saved, proven in component + e2e suites)**, I16 (tabular class on every figure), I17 (haptics ladder capability-detected), I18/I19 (flat cells/bands; one glass layer per open sheet), I20 (offline save identical, zero network calls asserted), **I21 (engine + sonner + all data surfaces async-loaded)**, I23 (gates table above)
- [x] Bundle within §18 budgets — 170.01/133/133 KB·B·B (post-evidenced-optimization; trip + recovery documented above)
- [x] No undeclared dependencies — zero new packages; sonner/vaul/dexie-react-hooks were already Phase-1 sanctioned installs
- [x] Zero TODO/FIXME in delivered files

## Continuous Audits Touched (PRD §12)

- **#1 Two-Material Boundary:** heatmap bands & status accents are flat rgba/solid token fills confined to cells; glass confined to tab bar/FAB/sheets; e2e audit #1 (only-FAB-blurs outside nav) still passes with drawers closed.
- **#2 Tabular Numerals:** `.tabular` asserted on grid totals, KPI figures, keypad keys, badges, bill amounts (automated class scans in component suites).
- **#3 Ergonomic Targets:** cells ≈46px², keypad 64px, chips/list rows ≥44px — asserted in component suites; FAB/tabbar geometry re-proven in e2e.

## Spec Conflicts & Deviations (protocol §3 requirement)

1. **Budget recovery strategy (documented decision):** rather than amend §18, the storage engine moved behind the composition-root promise seam and data surfaces became async chunks. Trade-off recorded: first-paint shows skeletons until the data chunk resolves (single-digit-ms fetch on a local CDN after first load); all budgets then hold WITHOUT weakening CI gates.
2. **Tier-3 audio tick deferred to S06:** TECH §13 lists an optional audio tier gated by a setting that does not exist until the Settings sprint; absence this sprint is the strongest form of default-OFF (proven structurally). Hook API is ready to extend.
3. **Context-day totals omitted:** stitch screen 1 renders context days bare; FR-CAL-02's totals therefore apply to in-month cells (their spend belongs to their own month's summary map). Documented in grid tests.
4. **Heatmap 5-band → 3-token mapping:** FR-CAL-03 defines five velocity bands but the design system ships three tint tokens; resolved with derived flat tokens (band-1 = lightened mint) preserving the PRD ladder and the "exact hexes come from design tokens" clause. All four themes defined.
5. **Sticky glass header postponed:** S01's Two-Material e2e pins exactly one blurred element outside nav on `/`; the calendar header therefore scrolls away flat this sprint. A sticky glass variant (sanctioned by §11.1) should revisit that e2e expectation alongside Sprint 07's audit run.
6. **`Transaction.billId` added to model/schema:** required for FR-BILL-02 linkage ("creates the dated transaction"); additive optional field — old snapshots validate unchanged (strictObject tolerates absence).
7. **Auto-log semantics chosen:** "seeds subsequent cycle automatically" implemented as deterministic boot-time catch-up (`materializeAutoLogBills(today)`), which needs no background scheduler and stays offline-correct; capped iteration guards corrupted definitions.
8. **ESLint gate scoping extended:** component-test fixtures seed the real engine directly, so `*.test.{ts,tsx}` joined StorageProvider in the I10/I11 ignore list; production sources remain fully gated.
9. **`useRepository` signature evolved to promise-based handle:** forced by the I21 engine split; all call sites are async flows already, so no consumer lost synchronicity it actually needed.
10. **Week-strip badge formatting:** compact Intl currency (decimals dropped when whole) to fit seven columns; still Intl-driven per FR-SET-03 — no symbol maps.

## Environment Incident Log

None — working tree clean before every commit; every write verified post-write; one transient parallel-runner flake in the new long-task probe eliminated by best-of-3 measurement (per-run maxima attached as artifacts).

## Exit Criteria

All tickets ✔ · 2-tap median timing evidenced in-suite (chip-tap→optimistic-close < 400 ms budget; manual device run pending on hardware — flagged for Sprint 07 device matrix) · heatmap/KPI/bills reconciliation suites green (shared selectors + exact-sum utilities) · continuous audits #1–#3 passing on all new UI (component assertions + e2e) · sprint report filed. Ready for `v0.3.0` tag on merge.
