# Issue #16 row-title truncation closeout handoff

Updated: 2026-12-01
Status: merged and closed; owner manual check pending on the retained branch
Previous handoff: [2026-11-23 sharding](HANDOFF_2026-11-23_ISSUE_25_SHARDING.md)
Supersedes: none. The sharding handoff remains the record for e2e sharding and the browser report job.

## Scope and authorization

Objective: stop row-title clipping in Day Detail, Week and Ledger at 360–390px with one shared rule, while keeping exact accessible names, exact amounts and no horizontal overflow.

Approved: implementation, review fixes, commit, push, PR, squash merge, CI reruns, the PR evidence comment, closing #16, the roadmap line, this handoff, and the lint cleanup (owner, 2026-12-01). The owner asked to keep the feature branch until a manual check, so deletion is not approved.

Requires approval: branch deletion, new features, and any test batch beyond what CI already ran.

Decisions and dependencies: theme-neutral `.row-title` and `.row-amount` utilities live in `src/app/globals.css`, outside every theme block. The full title stays the row's text rather than a duplicate screen-reader-only node. `Money` already emits an exact `sr-only` amount, so `.row-amount` only adds `flex`, `nowrap` and shrink protection. Day Detail expense and income buttons use `min-h-11` for 44pt targets. Nothing depends on a schema or storage change.

## Git and working state

- Workspace: `C:\Assigment\Calendar-Centric Personal Expense Management App`; npm cwd is `aura-spend`. PowerShell 5.1, Node 22, npm 11.
- This docs branch: `docs/issue-16-closeout`, based on `origin/main` at `6aa54d0`.
- HEAD at preparation: `6aa54d0`. This handoff cannot contain its own commit SHA.
- Feature branch: `fix/issue-16-row-title-truncation` at `dabf2e9`, squash-merged as `6aa54d0`. It is retained on `origin` and locally, at the owner's request.
- Main: `6aa54d0` (squash of PR #50), `242d687` (squash of PR #54).
- Changes on this branch: `alpha/roadmap/PREMIUM_UX_ROADMAP.md`, `AGENTS.md`, this handoff, and the unused-variable removal in `aura-spend/qa-evidence/dependency-readiness/deployed-runtime-smoke.mjs`.
- Index: empty. `opencode.json` is unchanged and untracked.
- Publication: PR #50 merged 2026-12-01T11:54Z; issue #16 CLOSED; this docs branch is its own PR and was not merged when this file was written. No deployment and no tag.

## Changes and review

- `aura-spend/src/app/globals.css`: `.row-title` (min-width 0, flex, overflow hidden, ellipsis, nowrap) and `.row-amount` (no shrink, nowrap).
- `aura-spend/src/components/calendar/DayTimeline.tsx`, `aura-spend/src/components/drawers/DayDetailDrawer.tsx`, `aura-spend/src/components/ledger/LedgerView.tsx`: shared classes plus 44pt Day Detail rows.
- Component tests in `WeekView.test.tsx`, `DayDetailDrawer.test.tsx`, `LedgerView.test.tsx`; four tests total, long titles, income, accessible names, large amounts.
- `aura-spend/e2e/row-truncation.spec.ts`: 16 cases, 360px and 390px across eight themes, covering Day Detail, Week and Ledger geometry, accessible names, exact amounts, title overflow, screenshots and per-case manifests.
- `aura-spend/src/utils/money.test.ts`: unused `CurrencyRate` import removed.

Independent review: Standards and Spec reviews both returned PASS on `717d096`. The later spec row-selection fix (`f7a6071`) and the import removal (`dabf2e9`) were exercised by green CI but were not independently reviewed.

## Verification evidence

| Check and observer | Command or manual flow, with cwd | Revision and working changes | Result and observed counts or behavior | Evidence |
| --- | --- | --- | --- | --- |
| Typecheck, agent | `npm run typecheck` in `aura-spend` | `dabf2e9` | PASS | CI quality job re-ran it |
| Lint, agent | `npm run lint` in `aura-spend` | `dabf2e9`, then this branch | PASS; 0 errors; the two earlier warnings are gone | CI quality job |
| Money unit file, agent | `npx vitest run src/utils/money.test.ts` in `aura-spend` | `dabf2e9` | PASS; 1 file, 99 tests | terminal output |
| PR #50 CI, agent readback | Quality, unit/coverage, size graph, build-budget, a11y, two shards, report, e2e-smoke | `dabf2e9` | PASS; shard 1 61 passed and 2 flaky, shard 2 59 passed and 0 flaky; all 16 row-truncation cases passed on the first attempt; report coverage verification passed | [Run 46626740025](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/46626740025) |
| Main CI, agent readback | Quality, unit/coverage, size graph, build-budget | `6aa54d0` | PASS; 131 files and 1407 tests; browser, a11y and smoke skipped by the push policy | [Run 46640879398](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/46640879398) |
| Owner capture and preview review, owner-reported | Viewed CI screenshots and the Vercel preview | `dabf2e9` | Reported done; no retained agent artifact | owner statement |

Deferred or unrun checks: local build, size and e2e, by owner instruction; browser and a11y on `main`, skipped by workflow policy; the docs-only diff did not warrant a full local suite. The 48-row capture set sits in the `e2e-comparison-1-shard-2` artifact and expires 30 days after the run.

Retries: shard 1 recorded 2 flaky tests on `toHaveCount` assertions in existing specs; both passed on retry. The first CI run on `717d096` failed 3 row-truncation cases because the spec selected seeded rows by position; `f7a6071` selects by amount instead.

Runtime acceptance: the PR browser runs exercised the static export at 360px and 390px across eight themes. The owner reports viewing the captures and the preview.

## Blockers and next step

Unresolved: none functional. Branch deletion waits on the owner's manual check. The critical Dependabot alert #59 on the default branch is separate work.

Recommended next step: the owner checks the retained branch or preview; then approve branch deletion and choose the next issue from the roadmap.

Authorization for that step: deletion needs explicit approval. Choosing the next issue is a fresh scope decision.

Read next: [roadmap #16 line](roadmap/PREMIUM_UX_ROADMAP.md), [PR #50](https://github.com/Anupam-Sing-h/visual-spend-manager/pull/50), [DEVOPS](DEVOPS.md).
