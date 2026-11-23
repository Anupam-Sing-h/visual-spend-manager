# Issue #5 — Reports size gate red at ~49.46KB (budget 40KB)

## Latest integration and verification (2026-10-31)

The attribution repair and dependency/file-plugin follow-ups are merged in [PR 29](https://github.com/Anupam-Sing-h/visual-spend-manager/pull/29) as main `533e4449ee632d2d3736b1317b5f616c811d672c`. Its file tree exactly matches tested head `4fa4731`. The successful [PR CI run 41129366897](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/41129366897) passed all 15 graph tests, a 14-entry manifest audit and all four gzip gates: Calendar 190.81/215, Reports 5.80/40, Ledger 1.49/55, Print 5.25/20 kB. The real checker also rejected a deliberate 1 B Calendar limit during the earlier plugin comparison.

The PR passed 131 files and 1388 tests with coverage gates met; browser results were 88 passed and one category-sort case passed on retry. Native Vercel deployment reports completion. Issue 5 remains open. A separate [main CI run 41133826660](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/41133826660) then failed one currency-gate initial-history Retry case, with 1387 tests passing; main build-budget was skipped, so the PR measurements are not a fresh passing main build. The cause remains unclassified.

Use the [current handoff](HANDOFF_2026-10-31_DEPENDENCY_READINESS.md) and [continuation prompt](NEXT_CHAT_CURRENCY_GATE_CI_PROMPT.md) for the next investigation. The sections below preserve historical measurements and acceptance states at their recorded revisions.

## Historical local repair (2026-10-22)

The owner approved implementation and verification on `fix/issue-5-size-attribution`, based on local `codex/issue-9@249cc79`. Both Reports and Ledger are in scope. The reported issue #18 measurements remain 51.83/40 and 57.55/55 gzip kB. They are not measurements of this repair.

The checker selected only the Calendar page manifest entry, despite describing a graph that includes both layouts. The saved export loads the Dexie chunk through all three routes; its source revision is unknown. Static storage imports already exist in the root and shell through privacy settings and haptics, so adding another storage import would not repair the measurement contract.

The local repair unions the root layout, shell layout, and page entries before calculating Calendar initial JS and Reports/Ledger increments. It checks those sets against exported script tags and verifies identical bytes in `.next` and `out`. Print retains its existing own-app-chunk metric. Limits remain 215/40/55/20 KB. Staging uses unique names, copy errors propagate, and manifests below 14 entries fail. `.next/size-attribution.json` records chunk hashes, bytes, source identity, and old/new accounting on the same artifact.

Independent source review passed. Typecheck and lint passed, with one existing unused `CurrencyRate` warning; the 15 size-graph tests passed. The serial unit run completed 130 files with 1367/1369 tests passing. A worker-start timeout omitted the 131st file, `budgetSuggestionValidation`, which passed 12/12 alone. Two unchanged issue #21 assertions failed: `overspendProjection.test.ts:163` omits the rolled-up Food crossing, and `TransactionEditSheet.test.tsx:520` expects a July budget notice but receives no description. The initial sandbox run failed collection with EPERM and supplies no assertion evidence.

The first fresh analyzed build had 14 entries and matched the exported scripts and bytes. Corrected gzip kB were Calendar 243.57/215 FAIL, Reports 6.83/40 PASS, Ledger 15.92/55 PASS, and Print 5.10/20 PASS. The old calculation on those same bytes reproduced 173.13/51.83/57.55/5.10. This established an accounting error for Reports and Ledger and a real Calendar overrun.

The owner committed the graph repair as `a1e5d9b` and added a post-mount chrome-settings snapshot, lazy update notifications, and client-only Ledger loading. Authorized amendment `2bf70ef649b4eaaea615cb2d6e6eddc53097353e` keeps the reactive subscription in `live.ts`, verifies cancellation and StrictMode, and disables unbudgeted Chrome CPU timing while retaining gzip byte limits. Final typecheck/lint, 15 graph tests, and 44 scoped app tests passed. A fresh 14-entry analyzed export passed graph/byte validation and all four gzip gates: Calendar 190.65/215, Reports 5.80/40, Ledger 1.49/55, Print 5.25/20 kB. Browser acceptance is pending owner manual verification after automated server readiness failed to reach a test. Full regression/coverage acceptance remains deferred with the two prior #21 assertions unresolved. No push, merge, deployment, or issue closure occurred.

Status (2026-10-19): **historical attribution fault diagnosed; pipeline fixed (PR #6); issue remains open.** Final PR #8 CI reports a green reports gate at **5.82/40 kB** on `fa3d715`; PR #8 is now merged as `6a0ac09`. Separate main run `39171010894` also PASS: reports **5.82/40 kB**, 14 manifest page entries, all four size gates green. Do not describe current merged `main` as red from the old measurements below. These green PR/main builds do not prove the nondeterministic attribution problem structurally resolved. Product work still requires an owner-approved option.

GitHub: `Anupam-Sing-h/visual-spend-manager#5` (diagnosis evidence) · PR #6 (pipeline fix only, no product code).

## Historical problem

The `reports` size-limit gate (PRD §8.1, ≤40KB gzip) fails, while P0-day records claimed 6.78KB and CI on PR #4 reported green — all for effectively the same code.

## Historical measurements (KB gzip, calendar / reports / ledger / print)

| Source | Calendar ≤180 | Reports ≤40 | Ledger ≤55 | Print ≤20 |
| --- | --- | --- | --- | --- |
| P0-day local claim | 164.87 | 6.78 | 50.09 | 6.45 |
| CI artifact, PR #4 (run 37468759255) | 164.87 | **49.47 FAIL** | 50.1 | 5.51 |
| Local clean rebuild, `main@8f50d8c` | 164.91 | **49.46 FAIL** | 50.1 | 5.51 |
| Local clean rebuild, P1 branch | 165 | 50.05 | 50.43 | 5.52 |

P1's own contribution to reports is ~0.6KB. The ~43KB is a ~94KB-raw Dexie chunk billed to the reports route graph.

Latest verified PR evidence: [CI 39169414456](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/39169414456) on `fa3d715`: calendar 209.85/215, reports 5.82/40, ledger 14.89/55, print 6.29/20 gzip kB; 14 manifest page entries. Calendar limit 215 reflects the later A19 amendment; the old 180 limit and suggested ~15KB headroom below are historical. Separate [main CI 39171010894](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/39171010894) on `6a0ac09` confirms the same four measurements and 14 manifest page entries. No new local rebuild performed for this docs refresh.

## Root cause (three independent faults)

1. **The gate measured garbage.** `.next` is append-only (21 of 40 chunk files currently unreferenced by the manifest); two exit-0 builds were observed with corrupt manifests (empty `pages:{}`, 8-instead-of-14 pages). Nothing validated build integrity before measuring. The P0-day 6.78 matches nothing and is the phantom.
2. **CI was false-green.** `npx size-limit | tee ...` without `pipefail` masks the failure (tee exits 0). CI actually measured 49.47 RED (artifact `11416895158`). Fixed in PR #6.
3. **Bundler nondeterminism is real.** Same code class assigns the Dexie chunk differently across builds (observed route-side `3278` and globally-shared `7655` on successive builds). Matches upstream Next.js #63201 (open) and discussion #92196; webpack #17009 (filesystem/entry order reshuffles splitting). Dependencies are pinned (Next 15.5.23 exact, `npm ci`, Node 22), so this is not version drift.

Mechanism detail: `.size-limit.mjs` `incrementalFiles()` bills route chunks minus the calendar baseline. Calendar's Dexie consumers sit behind `next/dynamic(ssr:false)` except one static edge (`CalendarHome.tsx:15` → `live.ts`), so whether Dexie lands shared or route-side is bundler luck.

## Suggestions

**For this issue (pick one):**
- (a) **Share Dexie into the shell baseline** (recommended) — static import of the storage seam in the shell layout; reports incremental drops to its own ~6KB; calendar absorbs a small share (has ~15KB headroom). Small, keeps budgets meaningful, removes luck.
- (b) Lazy-load the reports data layer — drops reports' bill at the cost of chart pop-in UX and real engineering. Only if (a) proves impossible.
- (c) Amend the PRD §8.1 budget (e.g. 40→55KB) — governance act needing owner sign-off; weakest option, recorded as amendment with rationale.

**To prevent recurrence (already proposed, pipeline half merged in PR #6):**
1. Hermetic builds + fail-closed manifest validation (done in PR #6).
2. CI as the single binding arbiter; local runs advisory.
3. Track chunk attribution per route in CI artifacts; alert on attribution shifts separately from growth.
4. Own split points for heavy deps (Dexie); warn at 90% of budget before blocking.

## Resume pointers (next session)

- Branch for pipeline fix: `fix/size-gate-pipeline` (PR #6, merged). Product attribution work remains unscoped; the earlier honestly-red `main` result is historical. Verify the current merged-main CI rather than assuming either red or structurally fixed.
- Key files: `aura-spend/.size-limit.mjs`, `.github/workflows/ci.yml`, `aura-spend/src/components/calendar/CalendarHome.tsx:15`, `aura-spend/src/services/storage/live.ts`, `aura-spend/src/app/(shell)/layout.tsx`.
- Ground-truth commands: `node -e "require('fs').rmSync('.next',{recursive:true,force:true})"` (in `aura-spend/`), then `npm run build`, then `npm run size`. A healthy manifest has 14 page entries.
- Do NOT "fix" by raising the budget quietly; do NOT treat local-only green runs as proof without a clean rebuild.
