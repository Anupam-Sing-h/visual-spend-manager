# Post-S07 Unplanned Work — Deep Review & Integration Advice

**Date:** 2026-09-06 · **Reviewer:** expert audit (read-only; no code changed)  
**Scope:** everything landed outside the v4.0 roadmap — 4 divergent branches + PRs #2/#3 already on `main`  
**Baseline:** `main` @ `d0a89e08` ("Optimize performance… (#3)", 2026-09-06)

> **CORRECTION (same day, post owner challenge):** v1 of this review misread two branches as "unmerged, needs salvage/rebase". Forensic re-check (two-dot `git diff main <branch>` + substance spot-checks on `main`, not three-dot diffs vs stale bases or `git cherry` patch-ids) proves **`feature/code-logic-quality-polish` was fully squash-merged as PR #3 and `feature/ui-ux-flow-polish` as PR #2** — both contain zero unique hunks vs `main`. Lesson recorded: for squash-merge workflows, three-dot diffs against old bases and cherry patch-ids both lie; only two-dot content diff + on-main spot checks tell the truth. Verdicts below are corrected; F1/F2/F3/`fix/`-branch findings stand.

| Branch | Base (age) | Commits | Diff vs main | Paper trail |
| :--- | :--- | :--- | :--- | :--- |
| `feature/expert-strategy-roadmap` *(current checkout)* | `d0a89e08` = main HEAD (fresh) | 12 (6 unique ×2 + self-merge) | 15 files, +175/−63 | none |
| `feature/code-logic-quality-polish` | `ef46f07` base, **fully merged as PR #3** | 6, all on main | **zero unique hunks** (two-dot diff shows only PR-#2 files the branch predates) | none |
| `feature/ui-ux-flow-polish` | `ef46f07` base, **fully merged as PR #2** | 5, all on main | **zero unique hunks** (two-dot diff shows only PR-#3 files the branch predates) | none |
| `fix/ui-polish-pwa-flow` | `e643b6e` (9 days stale, pre-rc.2) | 12 | 37 files, +1075/−239 | none |

**Already on `main` via PRs #2/#3 (squash, unlinked to these branches):** money Intl cache, midday date anchors, `todayIso` bills anchor, `useLiveAllTransactions` indexed ordering, QuickLog save-button + `selectedCategoryId`, KpiCard collapse, ledger date presets, tag suggestions, donut center readout, store-shallow consumers, vault-modal tweaks, `openDayDetail` month-realign — i.e. the **entire** content of both branches, verified file-by-file on `main`. The two branches are safe to delete; `git cherry`'s all-"+" output was a patch-id artifact of squash merges, correctly overruled by content evidence.

---

## Verdict per branch

| Branch | Verdict | Rationale |
| :--- | :--- | :--- |
| `feature/expert-strategy-roadmap` | **MERGEABLE after 1 product decision** (§1) | Fresh base, tests present, zero overlap with `fix/`; one duplicated field must be resolved first |
| `feature/code-logic-quality-polish` | **FULLY MERGED — delete branch, no action** | PR #3 contains every hunk (verified: money/live/dates/store/vault/bills items all present on `main`) |
| `feature/ui-ux-flow-polish` | **FULLY MERGED — delete branch, no action** | PR #2 contains every hunk (verified: collapse/presets/readout/bars/keypad/tags/drawer items all present on `main`) |
| `fix/ui-polish-pwa-flow` | **DO NOT MERGE as-is — rework required** (§4) | Stale base + silent data regression + near-zero tests + duplicated hunks |

---

## F1 — CRITICAL: `budgetStartDay` duplicates `paydayStartDay`; neither drives any computation

**Current branch** adds `budgetStartDay?: number` to global `AppSettings` (+ validation + settings select 1/5/10/15/20/25/28). The canonical `paydayStartDay?: number` already exists on per-month `MonthlyBudgetConfig` (TECH §5, PRD §9). Verified facts:

- `paydayStartDay` is **stored but never read** — zero references in `utils/`, `components/`, `hooks/`, `app/` (only tests, schemas, migration defaults).
- `budgetStartDay` is **written by UI but read by nothing** — the select persists, toasts confirm, and *no heatmap/KPI/burn/report math changes*.
- Net effect: **the user can set an anchor that does nothing.** A settings control that promises paycheck alignment while the engine ignores it is a trust defect in the exact area (money math) where this project forbids drift.

**Recommendation — Option A (preferred):** revert the `budgetStartDay` hunks (`models.ts`, `validation.ts`, settings page block, its tests). Keep `paydayStartDay` as the single canonical field. Implement anchor-aware months as a **proper future sprint**: blast radius is calendar matrix + heatmap `D` + KPI projection + burn gauge + reports + ledger month scoping (all currently assume calendar months).

**Option B (acceptable interim):** keep the settings control explicitly labeled as *"default anchor for future budgets"* that only seeds `paydayStartDay` on budget creation — no duplicate state, honest copy. Requires the seeding path + one TECH §23 line.

## F2 — HIGH: icon registry silently breaks old data + grows the curated universe off-spec

`fix/ui-polish-pwa-flow` rewrites `lib/categoryIcons.ts`:

1. **Deletes the `cart`/`bag` aliases.** S03-era persisted categories using those ids now fall through to neutral icons (`Tags`/`Tag`). Silent visual regression on real user data — no migration, no test.
2. **Grows the universe 21 → ~35 keys** (book, school, fitness, health, tools, music, apparel, shield, work, baby, pet, fuel, phone, receipt…) with no spec amendment (FR-CAT-01 curates the grid; TECH §15 budgets the icon cost).
3. **Replaces computed `CATEGORY_ICON_IDS` with a hardcoded list** — a second source of truth that can drift from the map (add a key, forget the list → invisible icon).
4. **Strips the provenance comments** (S03/S04 lineage, tree-shaking rationale).

**Required before merge:** restore the two aliases (2 lines); either revert to computed `CATEGORY_ICON_IDS` or add a test asserting list ≡ map keys; file a spec amendment for the enlarged universe (PRD §11 + TECH §15 token cost) or trim to the curated set. API surface (`categoryIcon`, `resolveCategoryIcon`, `isCuratedIconId`) is intact — good.

## F3 — HIGH: QuickLog save-button/state duplicated from `main`

`fix/ui-polish-pwa-flow` re-adds `selectedCategoryId`, `handleCategorySelection`, and the full `quick-log-save-button` block — **all already on `main`** (verified present). Merging as-is yields duplicate state and **duplicate `data-testid="quick-log-save-button"`** (breaks every selector-based test). **Drop these hunks at merge;** keep only genuinely new QuickLog changes if any survive a per-hunk pass.

## F4 — MEDIUM: overlap map and safe merge order (corrected)

With `code-logic` and `ui-ux` confirmed fully merged, the overlap picture simplifies drastically. The only remaining file-level collision risk is inside `fix/` versus already-merged work:

| Pair | Overlapping files |
| :--- | :--- |
| `fix` ∩ PR-#2-content-on-main | `CategoryManagerView.tsx`, `QuickLogDrawer.tsx`, `CategoriesSection.tsx`, `TrendsSection.tsx` |
| `fix` ∩ PR-#3-content-on-main | `CalendarHome.tsx`, `ReportsHome.tsx`, `RestoreModal.tsx` |
| `current` ∩ anything | **none — clean** (cut from current HEAD) |

**Order that minimizes pain:** (1) decide F1, merge `current` (squash → `main`, tag `v0.6.1`); (2) delete the two fully-merged branches (verification above is the evidence); (3) rework `fix` last (rebase onto new `main` → drop save-button/state hunks → restore `cart`/`bag` → add missing tests → full gates → squash-merge, tag `v0.6.2`). Never merge `fix` before `current` — rebase it onto the newest `main` instead.

## F5 — MEDIUM: zero paper trail (process failure, not code failure) — corrected mechanism

No sprint files, no tickets, no reports, no verification records for this work — a direct violation of the project's own §3 protocol and master §4.2 DoD. Corrected understanding of *how* it happened: PRs #2/#3 **are** the squash-merges of the `ui-ux`/`code-logic` branches (matching subjects, files, line counts), so no reimplementation occurred there — but nothing links branch→PR→verification except commit messages, and the `fix/` branch proves the failure mode is real: cut from a 9-day-stale base with no ticket context, it **blindly reimplemented the QuickLog save-button already on `main`** and regressed the icon registry. Concrete process fixes are step 5 of the execution plan below (unchanged): ticket IDs on every PR, no unverified merges, re-run affected S07 audit subset before any `v4.0` final tag.

## F6 — MEDIUM: `fix/` branch test coverage is ~zero

1075 insertions against **one 4-line test change** (`CategoryEditDrawer.test.tsx`) — while touching the S04-tested drawer (319-line suite), the tree-chart components, and tab navigation. Per I23/DoD this branch **cannot merge** until its suites prove the redesign didn't regress S04/S05 behavior. Contrast: `current` (4 test files), `ui-ux` (2 test files) arrive with evidence.

## F7 — LOW (acknowledged good work, keep as-is)

- `formatterCache` (`money.ts`, already on main via PR #3): unbounded `Map` in theory, bounded in practice (~4 currencies × few locales) — acceptable, no action.
- `useLiveAllTransactions` indexed ordering + `fetchActiveCategories` reuse: correct; Dexie `.filter()` runs in JS post-index — fine at ledger scale.
- `openDayDetail` month-realign: verified present on `main` (PR #2) — no action; genuine gap fix, correctly landed.
- Store-shallow consumers + vault-modal non-blocking tweaks: verified present on `main` (PR #3) — no action; the earlier "worth cherry-picking" note is withdrawn, the work is already shipped.
- Dead-code prune (`SettingsScratch`, boilerplate SVGs on `current`): good hygiene; confirm nothing imports them (report shows pure deletions — verified clean).
- `overflow: clip` body fix (`fix`): the *correct* modern approach (preserves `position: sticky`, unlike `hidden`) — keep, but re-verify sticky headers/ledger in S07-style audit after merge.
- KpiCard burn-allowance (`current`) vs S05 burn gauge vs PR #2 collapse: not yet checked for duplication — verify at merge that three burn-related surfaces don't contradict (gauge = projection vs cap; allowance = daily budget pace; collapse = viewport). If they disagree numerically, unify the math source.
- Duplicated commits on `current` (each change ×2 + self-merge `aa76dae`): harmless under squash-merge; stop self-merging remote twins — `git pull --rebase` instead.

---

## Recommended execution plan (ordered)

1. **Decide F1** (Option A recommended): revert `budgetStartDay` hunks OR spec the anchor sprint. Blocks `current`-branch merge.
2. **Merge `current`** (squash → `main`, tag `v0.6.1`), delete remote twin. Zero-conflict expected (fresh base, no overlaps).
3. **Delete the two fully-merged branches** (`code-logic`, `ui-ux`) — content verified 100% on `main` via two-dot diffs + substance spot-checks. No cherry-picks, no rebases needed.
4. **Rework `fix`**: rebase onto new `main` → drop save-button/state hunks → restore `cart`/`bag` + computed icon list → add missing tests (drawer, tree, tabs) → full gates → squash-merge, tag `v0.6.2`.
5. **Process lock-in** (§7): all future work gets a sprint file + tickets + report before code; PR titles reference ticket IDs; `main` accepts only squash merges from reviewed branches; re-run the S07 audit subset affected by UI changes (audit #1 boundary, #3 targets, #11 axe) before any `v4.0` final tag.
6. **Doc-sync**: TECH §23 entry per merged unit; PRD amendment only if the anchor sprint (F1-A) is approved; curated-universe amendment if the ~35-icon set is kept (F2).

## Open questions for the owner

1. F1: drop `budgetStartDay` (A) or keep as seeding default (B)?
2. F2: keep the ~35-icon universe (amend spec) or trim to curated 21?
3. `fix` branch `CategoryEditDrawer` redesign: approved direction, or restyle within S04's tested structure?
4. May the two deferred pins (S07 2-tap device timing, sticky-header expectation) ride along, or re-verify post-merge?
