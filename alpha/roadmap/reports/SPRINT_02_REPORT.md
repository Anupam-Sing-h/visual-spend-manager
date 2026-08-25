# Sprint 02 Report — Storage Engine, Dexie Database & Financial Math

**Branch:** `sprint/02-storage-math` · **Base:** `main` @ `v0.1.0` · **Commits:** one per ticket (+1 test fixup)
**Result:** 13/13 tickets ✔ · typecheck ✔ · lint ✔ · **238 tests green** (0.1→238) · static export build ✔ · size-limit exit 0 · I23 coverage gates enforced and passing

---

## Gate Evidence Snapshot

| Gate | Command | Result |
| :--- | :--- | :--- |
| Types | `npm run typecheck` | clean (strict, zero `any`) |
| Lint | `npm run lint` | clean (incl. new I10/I11 import gate) |
| Tests | `npm run test:coverage` | **238 passed**, thresholds enforced, exit 0 |
| Bundle | `npm run analyze` + `npx size-limit` | calendar 159.31 KB ≤ 180 KB · reports 136 B ≤ 40 KB · export 136 B ≤ 20 KB (exit 0) |

**I23 coverage proof (from `coverage-summary.json`, v8 provider):**

| File | Branches | Lines | Gate |
| :--- | ---: | ---: | :--- |
| `utils/money.ts` | **100%** | 100% | 100% mandated |
| `utils/mathAllocation.ts` | **100%** | 100% | 100% mandated |
| `utils/leafShortcuts.ts` | **100%** | 100% | 100% mandated |
| `utils/validation.ts` | 100% | 100% | ≥95% |
| `services/storage/DexieDatabase.ts` | 100% | 100% | ≥90% |
| `services/storage/DexieRepository.ts` | 95.57% | 99.59% | ≥90% |
| `services/storage/live.ts` | 100% | 100% | ≥90% |

Legacy Sprint-01 scaffolding (`StubRepository.ts` et al.) sits outside these gates by design and retires when `createStorageAdapter()` swaps engines (Sprint 03 wiring).

---

## Per-Ticket Evidence

### S02-T01 — Domain Models ✔
- `src/types/models.ts` matches TECH §5 field-for-field; float-cents contract documented on the `Cents` alias (runtime enforcement pointer → validation/money).
- **Consolidation decision:** `ThemeMode`/`AccentColor` now canonical in `models.ts`; `types/theme.ts` re-exports (Sprint-01 import sites unchanged). Recorded per ticket's carry-over note.
- Type-level negatives in `models.type.test.ts` via `@ts-expect-error` blocks: `AppSettingsRecord.id` literal-only, closed `SyncStatus` union, `Omit<Transaction, EntityBase>` input shape, recursive tree item, optional fields. If any forbidden assignment ever becomes legal, `tsc` flags the unused directive and fails.
- I23 gates activated in `vitest.config.ts` from this first commit (flat glob keys under `thresholds`).

### S02-T02 — Valibot Schema Pack ✔
- `src/utils/validation.ts`: `TransactionInputSchema` (note ≤500 boundary tested at 500/501, tags ≤5 at 5/6 + unique/non-empty elements, real-calendar date semantics incl. leap-day `2024-02-29` ✓ / `2026-02-29` ✗, HH:mm regex), `CategoryNodeSchema` (#RRGGBB), `AppSettingsSchema` (unknown currency `JPY` rejected with issue path `currencyCode`), `BackupSnapshotSchema` (strict v4 envelope discriminated on `format`+`version`), `LegacySnapshotV30Schema` (loose, `receiptPhotoUri`, unwrapped settings).
- `parseSnapshot`: admits v4 → `{kind:'v4'}`, legacy → `{kind:'legacy-v3.0'}`; `'2.1'` rejected explicitly with typed `SnapshotValidationError{code:'unsupported_version_2_1', detectedVersion:'2.1'}`; garbage → `invalid_snapshot` with top dot-paths embedded.
- Branch coverage landed at 97.14% then cleaned to **100%** after removing a dead `?? fallback`.

### S02-T03 — Dexie Database v1 + Singleton ✔
- `DexieDatabase.ts` verbatim TECH §6 (5 stores; `[date+categoryId]` compound asserted via `idxByName` keyPath `['date','categoryId']`; `appSettings` primary-key-only; comment pins Phase-2 outbox to a future `version(2)` block per I04).
- Integration tests under fake-indexeddb: opens, exact store list, index sets, native Blob row persistence.
- SSR guard: `vi.stubGlobal('window', undefined)` + fresh module import → throws exactly `"AuraSpendDatabase is client-only (Invariant I06)."`.
- Singleton identity: `getDatabase() === getDatabase()`; `resetDatabaseForTests()` closes + wipes (verified fresh instance, zero rows).

### S02-T04 — Transaction CRUD w/ Tombstones ✔
- Full lifecycle integration suite (`DexieRepository.test.ts`): add stamps UUIDv4 (regex-asserted), ISO-UTC timestamps, `version=1`, `local_only`; update bumps version + `updatedAt` preserving untouched keys; soft delete keeps the resident row with `isDeleted=true`; undo resurrects field-intact via `updateTransaction(id,{isDeleted:false})`; hard purge removes irreversibly.
- Float/negative cents rejected through the valibot intake AND through full-record revalidation on updates (floats cannot sneak in via `Partial`).
- Date/month queries return correct slices chronologically (time → createdAt tie-breaks covered) with tombstone exclusion; malformed keys rejected rather than silently empty.

### S02-T05 — Category CRUD, Reparent Integrity, Delete-Guard ✔
- Duplicate names blocked per parent scope (case-insensitive), identical names allowed across parents.
- Reparent A→descendant(A) (and self) rejected with typed `CategoryCycleError` BEFORE any write; valid reparent densely reindexes BOTH scopes — fixture asserts exact `[{name, orderIndex}]` arrays for old parent, new parent and roots (0..n-1, no gaps/dupes).
- **Property test:** seeded mulberry32 PRNG, 200 random ops (add/append/reparent with random targets incl. cycle-bait), asserting acyclicity (iterative DFS coloring) + per-scope index density every 10 ops and at the end.
- Delete-guard: blocked while transactions reference the node — typed `CategoryInUseError.blockers === 2`, count named in message; succeeds after reassignment leaving a recoverable tombstone; also blocked while active children exist (see deviation #7).
- Tree rollups §8.3 verified against hand-built fixtures: depth/path strings, bottom-up spend (income excluded, tombstones excluded, cross-month excluded) and budget-cap aggregation; archive toggles preserve historical month queries.

### S02-T06 — Budget Configs + Daily Spend ✔
- Upsert semantics proven: second `setMonthlyBudget` merges into the SAME row id (`second.id === first.id`, version+1); raw table count for the month stays exactly 1 (tombstone-resurrection path included).
- `getDailySpendSummary` equals manual fold on **500 randomized transactions** across three months with 12% tombstone rate, income/transfer mixes (seeded PRNG) — exact map equality.
- Income rows, transfers and tombstones excluded from sums; timezone-naive string dates respected end-to-end (no `Date` parsing anywhere in the aggregation).

### S02-T07 — Receipt Blob Attachments ✔
- Round-trip: deterministic 1 MB blob attached → SHA-256 of stored bytes equals original; `byteSize`/mime preserved; `Transaction.receiptId` linked.
- Intake guards: >5 MB typed `ReceiptTooLargeError` (exactly-at-ceiling accepted); disallowed mimes (`image/gif`, `application/pdf`) typed `UnsupportedReceiptMediaError`; attach to unknown/tombstoned tx refused.
- Re-attachment REPLACES prior blob (single row remains — no orphans); `deleteReceipt` unlinks owner (version bump); hard-deleting a tx purges its blob while soft-deleting retains it.

### S02-T08 — Settings Singleton (+ Vault Contract Completion) ✔
- First read seeds exactly ONE row with documented defaults (aurora-sage / emerald / USD / haptics ON / auto-snapshot ON / transparency & shield OFF), id literal `'app-settings'`; repeat reads never duplicate.
- Patch merge preserves unspecified keys; two sequential awaits accumulate (`INR` then `oled-black` both survive); hostile runtime payloads stopped by schema guard.
- Contract completion for interface parity: `createBackupSnapshot` emits a payload that passes `parseSnapshot` as v4 (receipt base64 decodes byte-exact); restore is validate-FIRST then transactional wipe+rewrite (`failed validation leaves current data untouched` test); `clearAllData` purges all five stores. Deep crypto envelope stays Sprint 06 per roadmap.

### S02-T09 — Live-Query Seam ✔
- `live.ts` ships all six `useLive*` functions with TECH §7 signatures over shared read models.
- renderHook proof: writes through the repository re-render hooks without manual invalidation (settings patch, month/day slices, daily-spend map, tree growth, leaf demotion on child add).
- **Cross-tab:** dual `AuraSpendDatabase` connection writing directly propagates into the first connection's hook (empirically probed BEFORE building: dexie v4 liveQuery observes other connections natively, including under fake-indexeddb — no custom bus required).
- Architecture rule added to `eslint.config.mjs` (`no-restricted-imports` over `src/components/**` + `src/app/**`). Negative proof: probe file importing `dexie` → lint exit 1 with I10/I11 message; probe removed.

### S02-T10 — Money Engine ✔
- Table tests: `"42"`→4200, `"42.5"`→4250, `"42.55"`→4255, `"0.05"`→5, comma decimals, leading zeros, max grammar value `999999999.99`→99999999999; >9 integer digits and third decimal rejected; whitespace tolerated, everything else `null`.
- Parse path contains NO `parseFloat`/`Number(` — enforced mechanically by a source-scan regression test reading the file.
- Formatting matrix: USD `$1,250.49`, EUR de-DE trailing `€`, GBP `£9.99`, INR `₹1,00,000.00` native grouping; negatives; defensive rounding branch; `navigator`-absent and empty-language fallbacks.
- **Fuzz:** 1k seeded keypad strings → `formatCents(parse(x))` display equals pure-string reconstruction exactly (zero artifacts).

### S02-T11 — Hare-Niemeyer Allocator ✔
- Canonical example: `allocateBudget(100000,[1,1,1])` → `[33334,33333,33333]`; ties hand the cent to lower orderIndex (`101 → [34,34,33]`, determinism re-run).
- Property suite: 1k randomized cases (budget ∈ [1,10⁹], 1–50 weights incl. zeros/duplicates) ⇒ `Σ ≡ parent` ALWAYS, non-negativity, monotonicity (heavier weight never loses; equal weights within 1¢), determinism probes every 25th case.
- Exactness engine: BigInt numerators/remainders internally — remainder ordering is EXACT integer comparison, immune to float drift at maximum scale (`999999999` across 7 uneven weights sums exactly).
- Edge cases: single child, zero parent (shortfall-0 path), empty/all-zero weights rejected, negative/fractional inputs rejected — 100% branches.

### S02-T12 — Leaf-Shortcut Scorer ✔
- Score math verified against hand-computed fixtures (freq-normalization + `e^(−h/24)` decay), including a recency-beats-frequency flip case.
- Tie-break chain orderIndex→name→id each proven; archived excluded; non-leaves excluded; future stamps clamp to zero decay and skip the frequency window; trailing window operationally capped at 50 (60-log pool outcome identical to newest-50 slice); injected clock flips rankings deterministically between two runs (650h shift pushes OLD's logs out of the 30d window).
- Wired into BOTH `DexieRepository.getLeafCategoryShortcuts` and `useLiveLeafShortcuts` (headroom fetch of 200 logs feeds the trailing-50 filter); repo-level ranking test proves usage beats fresher-but-unused leaves. 100% branches.

### S02-T13 — Calendar Matrix Generator ✔
- Golden months: Feb 2026 (Sunday start → 6 leading context days, 5×7, Jan 26 first cell / Mar 1 last), Feb 2028 leap (Feb 29 present, in-month), Dec 2024 → Jan 2025 spill (6 rows, last cell `2025-01-05`), Feb 2027 Monday-start non-leap (exactly 28 cells, zero context days), plus all seven 31-day months of 2026 structurally swept.
- Structural invariants asserted per fixture: weeks×7 exactly, ceil-to-week rows, `inMonth` count == daysInMonth, day-by-day continuity, Monday-start columns (weekday anchor assertions computed independently inside the tests, not trusted from memory).
- `isToday` correct under injected clock (single marked cell); hook memoization identity proven (same reference across rerenders; new month → new reference).

---

## Definition of Done Sweep (master §4.2)
- [x] typecheck + lint green on every ticket commit
- [x] 238-test suite green; I23 thresholds CI-enforced and passing (table above)
- [x] cited invariants honored — I01 (int cents + schema guards + digit-fold parse), I02 (randomUUID everywhere), I03 (exact-sum allocator + property proofs), I04 (schema pinned v1, forward-only comment contract), I06 (window guard + throw test), I10/I11 (seam-only reactive access + ESLint gate with negative proof), I12 (valibot-only validation; no new deps), I13 (Blob rows; base64 only transiently inside snapshot payload), I16 (formatting pairs with `.tabular`, documented on `formatCents`)
- [x] bundle delta within §18 budgets — byte-identical to Sprint 01 baseline (domain layer not yet consumed by routes; swap point ready in `createStorageAdapter`)
- [x] zero new runtime/dev dependencies
- [x] zero TODO/FIXME in delivered files

## Spec Conflicts & Deviations (protocol §3 requirement)
1. **S01 prerequisite gap:** "fake-indexeddb installed and wired into Vitest config" was only half true — the package existed but was never imported. Wired globally in `vitest.setup.ts` during T03 (first DB consumer).
2. **Vitest 4 thresholds API:** per-glob gates are flat keys inside `thresholds` (the `overrides:` wrapper seen in older docs fails typecheck). Implemented flat; unmatched globs verified inert so gates could activate from commit #1.
3. **Gate scoping:** I23 storage gates target `DexieDatabase/DexieRepository/live` specifically; `StubRepository` (~48% branches) stays outside until its retirement swap — gating it now would fail CI for scaffolding the sprint doesn't own.
4. **Error-name collision:** Dexie maps thrown errors by `name` and reserves `NotFoundError` — repository errors renamed `RecordNotFoundError` (test caught the wrap).
5. **IndexedDB key rule:** `null` parentIds aren't indexable, so root-scope sibling queries filter a table scan (categories stay small; documented on `activeSiblingsOf`).
6. **Delete-guard extension:** `deleteCategoryNode` additionally blocks while active CHILD categories exist (typed blocker count) — FR-CAT-04's letter covers only transactions; the guard prevents orphaned subtrees ahead of Sprint 04's guided flows.
7. **Move-path discipline:** `updateCategoryNode` refuses `parentId` changes (typed error pointing at `reparentCategoryNode`) so cycle detection + dense reindexing can't be bypassed.
8. **Money parse rejection style:** invalid keypad state returns `null` (normal UI condition enabling disabled-save states) rather than throwing — TECH §8.1 says "rejected", not "thrown"; documented on the function.
9. **Shared read models:** filters/sorting/rollups live once in exported helpers (`fetchTransactionsBy*`, `buildCategoryTree`, `summarizeDailySpend`, `readSettingsRow`) consumed by both repository and seam — files touched slightly beyond the barest deliverable lists, tagged to the owning tickets.
10. **Vault trio at T08:** `createBackupSnapshot/restoreFromSnapshot/clearAllData` implemented as plain serialization/wipe primitives because the interface demands them and settings was their last dependency; crypto envelope intentionally deferred to Sprint 06 (TECH §16).
11. **Cross-tab mechanism:** verified empirically (probe script, since removed) that dexie v4 liveQuery observes second connections under fake-indexeddb — the seam therefore needs no BroadcastChannel bridge; the simulated dual-connection test encodes this guarantee.
12. **Test-realm Blob nuance:** fake-indexeddb's Node-side structuredClone cannot clone jsdom-realm Blobs; storage tests construct `node:buffer` Blobs. Production browsers have single-realm Blobs — unaffected.
13. **BigInt literals:** tsconfig targets ES2017 where `0n` is a type error; used `BigInt(0)` to avoid touching Sprint-01 compiler config (runtime support unaffected on PRD §4.1 baselines).

## Environment Incident Log
None observed this session — every write verified post-write; working tree clean before each commit.

## Exit Criteria
All tickets ✔ · coverage gates enforced and passing · architecture import-rule active (negative-proofed) · full suite + static build + budgets green · sprint report filed. Ready for `v0.2.0` tag on merge.

---

## Post-Merge Verification (2026-08-24, maintainer-confirmed)

| Item | Status |
| :--- | :--- |
| Squash-merged to `main` (`86ec025`) · tag `v0.2.0` pushed | ✔ |
| Sprint branches retired (`sprint/02…`, `sprint/01…`, `chore/ci-node24…`) | ✔ |
| Carry-over notes issued | ✔ S04-T04 child-blocker flow · S03-T01 Stub retirement · S03 Quick-Launch budget watch · PRD FR-CAT-04 clause (A12) |
| Vercel redeploy | Expected: zero visible change (domain layer) |
