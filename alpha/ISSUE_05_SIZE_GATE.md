# Issue #5 — Reports size gate red at ~49.46KB (budget 40KB)

Status: **diagnosed, pipeline fixed (PR #6), product fix PENDING — do not implement until the owner picks an option below.**

GitHub: `Anupam-Sing-h/visual-spend-manager#5` (diagnosis evidence) · PR #6 (pipeline fix only, no product code).

## Problem

The `reports` size-limit gate (PRD §8.1, ≤40KB gzip) fails, while P0-day records claimed 6.78KB and CI on PR #4 reported green — all for effectively the same code.

## Measurements (KB gzip, calendar / reports / ledger / print)

| Source | Calendar ≤180 | Reports ≤40 | Ledger ≤55 | Print ≤20 |
| --- | --- | --- | --- | --- |
| P0-day local claim | 164.87 | 6.78 | 50.09 | 6.45 |
| CI artifact, PR #4 (run 37468759255) | 164.87 | **49.47 FAIL** | 50.1 | 5.51 |
| Local clean rebuild, `main@8f50d8c` | 164.91 | **49.46 FAIL** | 50.1 | 5.51 |
| Local clean rebuild, P1 branch | 165 | 50.05 | 50.43 | 5.52 |

P1's own contribution to reports is ~0.6KB. The ~43KB is a ~94KB-raw Dexie chunk billed to the reports route graph.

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

- Branch for pipeline fix: `fix/size-gate-pipeline` (PR #6). Product work not started; `main` still fails the gate honestly.
- Key files: `aura-spend/.size-limit.mjs`, `.github/workflows/ci.yml`, `aura-spend/src/components/calendar/CalendarHome.tsx:15`, `aura-spend/src/services/storage/live.ts`, `aura-spend/src/app/(shell)/layout.tsx`.
- Ground-truth commands: `node -e "require('fs').rmSync('.next',{recursive:true,force:true})"` (in `aura-spend/`), then `npm run build`, then `npm run size`. A healthy manifest has 14 page entries.
- Do NOT "fix" by raising the budget quietly; do NOT treat local-only green runs as proof without a clean rebuild.
