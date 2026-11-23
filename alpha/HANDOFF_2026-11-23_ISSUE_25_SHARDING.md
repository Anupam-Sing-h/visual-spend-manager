# Issue #25 e2e sharding closeout handoff

Updated: 2026-11-23
Status: accepted; #34 and #25 merged to main and CLOSED on 2026-11-23; #24 remains OPEN
Previous handoff: [2026-11-18 offline PR](HANDOFF_2026-11-18_OFFLINE_PR.md)
Supersedes: none. The offline handoffs remain the record for hydration repair and deployment.

## Scope and authorization

Objective: stabilize the two flaky e2e tests in #34, then roll out two-shard browser execution for #25 without changing the required `e2e-smoke` check.

Approved: the owner approved implementation, verification, commits, pushes, PRs and merges for #34 and #25, then approved closing both issues and this docs closeout. One-time merge exceptions were granted and consumed for PR #35 and PR #36; no setting, hook or autonomy policy changed.

Requires approval: branch deletion, deployment, and any new feature or test batch. Issue #24 remains OPEN; no implementation is recorded.

Decisions and dependencies: two shards, one worker each, are the PR and Nightly default. The report job verifies that the shard union matches the unsharded inventory exactly once. PR artifacts keep 30 days; Nightly keeps 90. `serial`, `two-workers`, `shards-build` and `shards-reuse` stay opt-in. See [DEVOPS](DEVOPS.md).

## Git and working state

- Workspace: `C:\Assigment\Calendar-Centric Personal Expense Management App`; npm cwd is `aura-spend`. PowerShell 5.1, Node 22, npm 11.
- HEAD at preparation: `a3c903c` (the docs branch base; this handoff cannot contain its own final SHA).
- Main: `a3c903c` (squash of PR #37), `a10a005` (squash of PR #36), `a6b3ec3` (squash of PR #35).
- Branch `test/list-polish-seed-wait` at `e0d5938` merged as `a3c903c`; branch not deleted.
- `fix/issue-25-e2e-flakes` at `22bb0f1` merged as `a6b3ec3`; `perf/issue-25-e2e-sharding` at `cbfbe23` merged as `a10a005`.
- This docs closeout: `docs/offline-and-sharding-closeout`, based on `origin/main` at `a3c903c`. It carries the pending offline handoffs and this handoff.
- Publication: this handoff is committed on `docs/offline-and-sharding-closeout` in PR #38, which is open and pending merge. #25 and #34 were CLOSED on 2026-11-23; #24 remains OPEN. No branch was deleted and no deployment was performed.
- The main checkout still has the preexisting uncommitted docs on `fix/deployed-offline-routing`. They are ported here and should be cleaned from that checkout only after this docs PR merges.
- Index: empty. Preserve `opencode.json` unchanged and untracked.

## Changes and review

- `.github/workflows/e2e-comparison.yml`: new `sharded` mode, `retention-days` input, and report-merge verification.
- `.github/workflows/ci.yml`: PR browser default `mode: sharded`, retention 30; `e2e-smoke` wrapper keeps the required check name.
- `.github/workflows/nightly.yml`: scheduled default `mode: sharded`, retention 90; comparison opt-in.
- `aura-spend/scripts/verify-e2e-comparison.mjs`: inventory, duplicate, missing and failure checks.
- `aura-spend/e2e/offline-resilience.spec.ts`: `blockSpuriousOnlineEvents` in the two navigating tests.
- `aura-spend/e2e/list-polish.spec.ts`: waits for the six seed roots (30s); sort assertions keep 15s.
- `alpha/DEVOPS.md`: default, evidence, retention, rollback and Docker stance.
- `alpha/AGENT_VERIFICATION.md`: offline `online`-event trap.

Independent review: agent reviews covered the #35 and #36 diffs; no GitHub review records exist. PR #37 had no separate independent review; the owner accepted it as test-only after green CI. The #25 rollout review found the wrapper working-directory bug and the list-sort seed race, fixed in `a487fd7` and `cbfbe23`. This docs diff was independently reviewed on 2026-11-23; its findings are addressed in this branch.

## Verification evidence

| Check and observer | Command or manual flow, with cwd | Revision and working changes | Result and observed counts or behavior | Evidence |
| --- | --- | --- | --- | --- |
| Matched serial vs two-shard comparison, agent | Pinned Playwright 1.62.1 image, two matched pairs | `9ade959`, serial and sharded | PASS; serial 10m52s and 11m07s, two shards 6m38s and 6m27s; median 10m59s to 6m32s (40.5%); 360 outcomes, 0 retries; browser-plus-report minutes about 12% higher | [Runs 44730947027](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/44730947027), [44730952662](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/44730952662), [44734638805](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/44734638805), [44734644571](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/44734644571); artifacts in PR #36 and DEVOPS section 6.2 |
| PR #36 CI, GitHub readback | Workflow quality, test, build-budget, two shards, report | `cbfbe23` | PASS; 46 + 44, 0 flaky, 0 retries, 90 verified; 13m53s | [Run 44887615164](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/44887615164) |
| Nightly `workflow_dispatch` (scheduled browser job), GitHub readback | Two-shard browser job | `a487fd7` | PASS; 46 + 44, 0 flaky, 0 retries, 90 verified; 7m04s | [Run 44886953623](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/44886953623) |
| Main CI, GitHub readback | Workflow quality, test, build-budget | `a10a005` | PASS; 131 files and 1392 tests; browser jobs skipped by the PR-only policy | [Run 44894459334](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/44894459334) |
| Nightly `workflow_dispatch` (scheduled browser job), GitHub readback | Two-shard browser job | `a10a005` | PASS with one flake; 46 + 44, 90 verified; the fresh-defaults seed wait timed out at 15s and passed on retry 1 | [Run 44895656654](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/44895656654) |
| PR #37 CI, GitHub readback | Full PR workflow | `e0d5938` | PASS; quality, test, build-budget, both shards, report and `e2e-smoke` | [Run 44897231965](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/44897231965) |
| Nightly `workflow_dispatch` on merged fix (scheduled browser job), GitHub readback | Two-shard browser job | `a3c903c` | PASS; 46 + 44, 0 flaky, 0 retries, 90 verified; shards 368s and 369s | [Run 45136423733](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/45136423733) |
| Artifact retention, GitHub readback | Artifact list and expiry fields | PR #36 and Nightly runs | PASS; PR artifacts expire 2026-12-21 (30 days), Nightly 90 days | GitHub artifact pages |

Deferred or unrun checks: branch deletion, deployed-app browser acceptance, and the device gate. The Nightly cron trigger was not exercised in these dispatches. PR #37's test-only change was exercised only in CI; no local run. No local full-suite rerun was performed for the docs-only change.
Retries: Nightly `44895656654` flaked once in the fresh-defaults seed wait and passed on retry. #37 replaced the single-card 15s wait with a six-root 30s wait. The next Nightly on `a3c903c` had 0 retries.
Runtime acceptance: the PR and Nightly runs above were exercised and read back. Each sharded PR/Nightly run's report verified 90 tests against the unsharded inventory.

## Blockers and next step

Unresolved: none for #34 and #25. Issue #24 remains OPEN; no implementation is recorded.

Recommended next step: after this docs PR merges, clean the redundant uncommitted docs from the `fix/deployed-offline-routing` checkout, then research Issue #24. Delete the merged branches only after explicit approval.

Authorization for that step: issue closure is complete and this docs closeout is approved. Branch deletion and new feature implementation are not.

Read next: [DEVOPS](DEVOPS.md), [verification guidance](AGENT_VERIFICATION.md), [PR #36](https://github.com/Anupam-Sing-h/visual-spend-manager/pull/36), [PR #37](https://github.com/Anupam-Sing-h/visual-spend-manager/pull/37), [the #25 closeout comment](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/25#issuecomment-7095485531), and [the #34 closeout comment](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/34#issuecomment-7095486978).
