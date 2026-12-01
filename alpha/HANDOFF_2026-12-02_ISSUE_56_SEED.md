# Issue #56 starter-taxonomy seed closeout handoff

Updated: 2026-12-02
Status: fix merged and issue closed. Repeated browser runs are deferred.
Previous handoff: [2026-12-01 row-title](HANDOFF_2026-12-01_ISSUE_16_ROWTITLE.md)
Supersedes: none. The row-title handoff remains the record for issue #16.

## Scope and authorization

Objective: stop the starter taxonomy from staying permanently incomplete (4 of 6 parents) when a full page load interrupts the first-boot seed.

Approved for the fix: implementation, verification, the feature commit and push, PR #58, publication of the proof and review notes, squash merge, and issue closure.

Approved for the docs: the TECH_STACK changelog, P1-08 roadmap line, handoff, and AGENTS index. The owner said to continue after the proposed docs commit, push, PR, and merge-check.

Requires approval: merging the docs PR, deleting `fix/issue-56-seed-taxonomy-atomic` or `proof/58`, running a repeated browser batch, or starting new feature work.

Decisions and dependencies: the owner approved an atomic install. All nodes and `taxonomySeededAt` commit in one IndexedDB transaction that re-reads the marker. An aborted transaction commits no writes. The fix leaves existing partial category sets unchanged because a repair could bring back categories that users deleted. The existing adopt path can still stamp the marker. The schema and Dexie version stay the same.

## Git and working state

- Workspace: `C:\Assigment\Calendar-Centric Personal Expense Management App`; npm cwd is `aura-spend`. PowerShell 5.1, Node 22, npm 11.
- This docs branch: `docs/issue-56-closeout`, based on `origin/main` at `8c248f1`.
- HEAD at preparation: `8c248f1`. The docs changes were uncommitted.
- Feature branch: `fix/issue-56-seed-taxonomy-atomic` at `40839e7`, squash-merged as `8c248f1`. Retained on `origin` and locally.
- `origin/main`: `8c248f1` (squash of PR #58). Local `main`: `0a4d7df` at preparation.
- Changes on this branch: `alpha/TECH_STACK.md`, `alpha/roadmap/PREMIUM_UX_ROADMAP.md`, `AGENTS.md`, this handoff.
- Index: empty at preparation. `opencode.json` is unchanged and untracked.
- Publication: [PR #58](https://github.com/Anupam-Sing-h/visual-spend-manager/pull/58) merged at 03:22:29 +05:30 on 2026-12-02. The [L4 bundle](https://github.com/Anupam-Sing-h/visual-spend-manager/tree/proof/58/bundles/20261201T215036Z-issue-56-seed-taxonomy-atomic) is on `proof/58`. [Issue #56](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/56#issuecomment-7326992655) closed as completed. Vercel preview passed on the PR; production deployment was not verified. No tag was created.
- The squash commit body repeats the subject on its first line.

## Changes and review

- [`IExpenseRepository.ts`](../aura-spend/src/services/storage/IExpenseRepository.ts): adds `seedStarterTaxonomy`, `StarterCategoryNode`, and `StarterCategoryLeaf`.
- [`DexieRepository.ts`](../aura-spend/src/services/storage/DexieRepository.ts): the transactional install re-reads the marker inside the transaction; `buildCategoryRecord` is shared with `addCategoryNode`; `mergeSettingsRow` is shared with `updateSettings`.
- [`seedTaxonomy.ts`](../aura-spend/src/services/storage/seedTaxonomy.ts): the fresh/adopt split is kept, then one `seedStarterTaxonomy` call replaces the marker-before-insert loop.
- [`seedTaxonomy.test.ts`](../aura-spend/src/services/storage/seedTaxonomy.test.ts): 6 to 15 tests; unmarked partial vault, root and leaf insert failures, clean retry, two racing callers, cold-row settings merge, stored preferences surviving the stamp, insertion order.
- [`e2e/helpers.ts`](../aura-spend/e2e/helpers.ts): adds `waitForTaxonomySeed`. [`openList()`](../aura-spend/e2e/list-polish.spec.ts) and [`openTree()`](../aura-spend/e2e/tree-polish.spec.ts) wait for the seed before navigating to `/categories`.

Independent code review: Standards and Spec passed with fixes requested for settings coverage and the browser helper comment. The follow-up checked the shared settings merge against the original. The final revision `40839e7` includes the requested changes. See the [PR #58 review note](https://github.com/Anupam-Sing-h/visual-spend-manager/pull/58#issuecomment-7326859848).

## Verification evidence

| Check and observer | Command or manual flow, with cwd | Revision and working changes | Result and observed counts or behavior | Evidence |
| --- | --- | --- | --- | --- |
| Seed unit file, agent | `npm test -- src/services/storage/seedTaxonomy.test.ts` in `aura-spend` | `40839e7` | PASS; 1 file, 15 tests | proof bundle step 1; published to `proof/58` |
| Settings unit file, agent | `npm test -- src/services/storage/DexieSettings.test.ts` in `aura-spend` | `40839e7` | PASS; 7 tests | terminal output, no retained artifact |
| Typecheck, agent | `npm run typecheck` in `aura-spend` | `40839e7` | PASS; no diagnostics | proof bundle step 2 |
| Lint, agent | `npm run lint` in `aura-spend` | `40839e7` | PASS; no errors or warnings | proof bundle step 3 |
| Full serial suite, agent | `npx cross-env VITE_CONFIG_NATIVE_IGNORE_WARNING=true vitest run --fileParallelism=false` in `aura-spend` | `40839e7` | PASS; 131 files, 1,416 tests | terminal output, no retained artifact |
| Coverage, agent | same command with `--coverage` | `40839e7` | PASS; exit 0; `DexieRepository.ts` branches 90.21% (332/368) against a 90% gate | terminal output, no retained artifact |
| PR #58 CI, agent readback | quality, test, build-budget, a11y, two browser shards, browser report, e2e-smoke, Vercel | `40839e7` | PASS: 10 checks succeeded. `browser / export` skipped by workflow policy. | [run 46746084707](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/46746084707); proof bundle step 4 |
| Browser runs, agent readback | browser shards and report job | `40839e7` | PASS: shard 1 verified 63 of 63 and shard 2 verified 59 of 59. The report recorded zero failures, flakes, or retries. All seven `list-polish` cases passed on the first attempt. | [shard 1 log](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/46746084707/job/143000208545); proof bundle step 5 |
| Base comparison, agent | same seed unit command in a detached worktree at the pre-fix base | `0a4d7df` | Base bundle NOT VERIFIED. All 6 old tests passed; the `15 passed` count check failed because the new cases were absent. This run did not reproduce an interrupted seed. | base bundle inside the head proof bundle |
| Merge gate, agent | `kaddu merge-check --pr 58 --json` | `40839e7` | PASS: `allowed: true`, all ten gates | terminal output, no retained artifact |
| Main CI, agent readback | push-triggered CI | `8c248f1` | PASS: quality, test, and build-budget. Browser, a11y, and e2e-smoke were skipped by the push policy. | [run 46753674055](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/46753674055) |

Deferred or unrun checks: repeated browser runs with `--repeat-each` are DEFERRED pending approval. A forced reload during the transaction in a real browser is UNRUN. Local build, `npm run size`, and local e2e are UNRUN.

Retries: none on the final PR CI. Earlier, the first local non-serial full-suite attempt hit the existing `LedgerViewT10` timing assertion; the permitted solo retry passed, and the serial rerun passed.

Runtime acceptance: PR CI exercised the static export in Chromium. All seven `list-polish` cases passed on the first attempt. Those specs wait for the seed before navigating. The unit tests exercised rollback by failing inserts mid-transaction and then retrying.

## Blockers and next step

Unresolved: none functional. The repeated-run e2e batch and branch deletion wait on the owner. The critical Dependabot alert #59 on the default branch is separate work.

Recommended next step: repeat `e2e/list-polish.spec.ts` three times with `--repeat-each=3`. Check that all 21 cases pass without retries.

Authorization for that step: approval still required for the e2e batch; listing the command grants no permission.

Read next: [TECH_STACK §23](TECH_STACK.md#23-cross-references--changelog), [PRD](PRD.md) for first-run behavior, P1-08 in the [premium UX roadmap](roadmap/PREMIUM_UX_ROADMAP.md), and the [verification guidance](AGENT_VERIFICATION.md).
