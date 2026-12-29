# Issue #73 A1 in-flow notices handoff

Updated: 2026-12-29 17:20 +05:30
Status: acceptance pending; PR #74 passed every required CI job on `cac8d4d` and these documentation edits are included in the same branch for merge. Temporary CI stopgaps remain in the workflows and need removal later.
Previous handoff: [2026-12-10 issues #20, #23, and Dependabot #61 closeout](HANDOFF_2026-12-10_ISSUES_20_23_DEP61_CLOSEOUT.md)
Supersedes: [2026-12-10 issues #20, #23, and Dependabot #61 closeout](HANDOFF_2026-12-10_ISSUES_20_23_DEP61_CLOSEOUT.md) for current branch state, Issue #73 A1 implementation, PR #74 and its CI evidence. Historical evidence in the prior handoff stays tied to its recorded revision.

## Scope and authorization

Objective: move Issue #73 A1 notices into normal flow so save and delete notices do not cover the calendar header's Next month arrow, keep deliberate Undo working at 360px and 390px, preserve Day Detail's inline Undo, remove the unused Sonner dependency, publish PR #74 and record the outcome.

Approved:
- A1 implementation on `fix/issue-73-a1-toast-placement` from `main@43b81cd` as commit `aafaf0c`, with push and PR #74 publication, under owner instructions from 2026-12-22 and 2026-12-24.
- Temporary CI stopgap commits `d4b7bd4` and `b6df1c0`, adding `continue-on-error: true` to all artifact upload steps and the `e2e-comparison.yml` report job, under owner instructions on 2026-12-29. The owner asked for a later reminder to remove these stopgaps.
- Fix commits `27d2700`, `a8d61e5` and `cac8d4d` on PR #74, with push and CI reruns, under owner instructions on 2026-12-29. `a8d61e5` adds an owner-requested 44px fix for the pace navigator in the same PR as a separate commit.
- Owner conditional approval covers committing and pushing this A1 documentation on PR #74, merging PR #74 after green CI, updating the roadmap A1 line to `SHIPPED`, and checking the Issue #73 A1 checkbox. Each action remains conditional on the observed CI state.

Requires approval: deleting the feature branch, removing the temporary `continue-on-error` stopgaps, changing artifact retention, or publishing A2. A2 work remains uncommitted on a separate branch and needs its own publication approval.

Decisions and dependencies:
- A1 uses a framework-free notice store (`src/lib/noticeStore.ts`) and a `NoticeHost` component in page and overlay scopes. Page hosts render in flow below page headers. Overlay hosts render inside `SheetShell` and the custom overlays so notices stay visible above the scrim and inside the focus boundary.
- `DayDetailDrawer` keeps its inline Undo. `DayTransactionDeleteAction` suppresses the duplicate delete notice when the inline Undo is available. A save notice from an earlier Quick Log can still move into the overlay host, so tests target the inline status region.
- `TrendsSection` pace navigator buttons now carry `shrink-0`. A long year-crossing week label at 320px no longer compresses the 44px buttons.
- Temporary CI stopgaps in `.github/workflows/ci.yml`, `.github/workflows/e2e-comparison.yml` and `.github/workflows/nightly.yml` must be removed after the artifact quota and retention cleanup. Do not treat them as permanent workflow behavior.
- A2 Privacy Shield needs to mask notice copy in both page and portal hosts. Both scopes live under `<html>`, so the CSS keyed to `html[data-privacy-shield="true"]` reaches both. The A2 implementation and handoff remain uncommitted on `feat/issue-73-a2-privacy-shield`.

## Git and working state

- Workspace and branch: A1 worktree `C:\Users\anupa\AppData\Local\Temp\opencode\visual-spend-a1-workflow` on `fix/issue-73-a1-toast-placement`; app commands run from `aura-spend/` with Node 22, npm 11 and PowerShell 5.1. The main worktree is on `feat/issue-73-a2-privacy-shield` with uncommitted A2 work; preserve it.
- HEAD: `cac8d4d477cd38992fff999d984506dfd32df50c` before this documentation commit. This handoff records the source state and cannot contain its own commit SHA.
- Base and dependencies: branched from `main@43b81cd`. PR #70 and `fix/issue-22-remove-row-actions` remain untouched and unmerged.
- Commits on the branch: `aafaf0c` (A1 implementation), `d4b7bd4` and `b6df1c0` (temporary CI stopgaps), `27d2700` (A1 e2e alignment), `a8d61e5` (pace navigator 44px fix), `cac8d4d` (week-view reload wait in the A1 e2e spec), followed by this documentation commit.
- Uncommitted documentation edits in this worktree: `AGENTS.md`, `alpha/roadmap/PREMIUM_UX_ROADMAP.md`, and this new handoff. They do not include the A2 handoff, A2 pointer, A2 index row or A2 roadmap line.
- Index: none, before staging this documentation commit.
- Publication: `fix/issue-73-a1-toast-placement` is pushed to `origin`; [PR #74](https://github.com/Anupam-Sing-h/visual-spend-manager/pull/74) is open with base `main`. CI run [52510772350](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/52510772350) passed every required job on `cac8d4d`; `browser / export` was skipped by workflow design. No merge, main integration, issue closure, branch deletion or production deployment has happened.

## Changes and review

- A1 replaces fixed Sonner notices with the in-flow store and host. `NoticeHost` keeps a polite live region mounted, uses `sr-only` when empty, renders notices in normal flow, uses `role="alert"` for errors, and routes notices to the active overlay host when one is open.
- Overlay hosts live in `SheetShell`, `RestoreModal`, `WipeAllConfirmModal`, `BackupPasswordModal`, `CurrencySelectSheet`, `CategoryEditDrawer`, `NodeInspectorSheet`, `MoveCategorySheet`, `DeleteGuardSheet` and `IOSInstallSheet`. Modal cards received max-height and scroll so notices do not push actions off-screen.
- The initial A1 code diff received three independent review passes. The blocking gap was notices from overlays outside `SheetShell` rendering behind their scrims. All overlay primitives received hosts, close transition routing was fixed, and the final scoped review found no blocking or should-fix findings.
- Independent review of the CI fix diff `27d2700` and `a8d61e5` passed with no findings. Independent review of the reload wait fix in `cac8d4d` passed with no findings.
- An independent review of the documentation draft found six issues: a placeholder review statement, the handoff filename date, overbroad "every job" wording, missing downstream failure detail for run 52479678195, imprecise attempt 1 wording and a stale AGENTS index sentence. All six were corrected before commit; scoped re-review passed with no remaining findings.
- A2 coordination was checked read-only against `usePrivacyShield`, `PrivacyShieldOverlay`, `globals.css`, `Money`, `MetricCard`, `GaugeArc`, chart and ARIA components, notice call sites and both `NoticeHost` scopes. A2 production code was not part of this branch.

## Verification evidence

| Check and observer | Command or manual flow, with cwd | Revision and working changes | Result and observed counts or behavior | Evidence |
| --- | --- | --- | --- | --- |
| Local targeted checks before `aafaf0c`, agent-delegated verifier | `npm run typecheck`, `npm run lint`, then targeted Vitest for `NoticeHost`, `SheetShell`, `TransactionEditSheet`, `BackupScreen`, `WipeAll`, `CategoryEditDrawer`, `UpdateFlow` and `Installability` in `aura-spend/` | Final pre-commit tree matching `aafaf0c` | PASS; typecheck exit 0, lint exit 0, 8 test files and 67 tests passed. | Local verifier output, not retained |
| PR #74 CI run 52479678195 attempt 2, GitHub Actions | `quality`, `test`, `build-budget`, `a11y`, `browser` shards and downstream jobs | `a8d61e5` before `cac8d4d` | PARTIAL PASS; `quality`, `test`, `build-budget`, `a11y` and browser shard 2 passed. Browser shard 1 failed in `issue-73-a1-notices.spec.ts` after reload because week view persists and the test waited for the month-only `calendar-grid`. `browser / report` then failed its shard verification, and `e2e-smoke` failed because shard 1 failed. The fix is `cac8d4d`. | [Run 52479678195](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/52479678195) |
| PR #74 CI run 52510772350, GitHub Actions | Full `CI` workflow: `quality`, `test`, `build-budget`, `a11y`, browser shards 1 and 2, browser report, `e2e-smoke` | `cac8d4d` | PASS; every required job succeeded. `quality` passed. `test` passed 135 unit files and 1474 tests, size graph 15 of 15, shard selection 5 of 5. `build-budget` passed the static export, 14 manifest page entries and all size gates. `a11y` passed 78 tests, including the 320px target audit. Browser shard 1 passed 71 tests and shard 2 passed 63 tests, both including the new 360px and 390px A1 notice spec. Browser report and `e2e-smoke` passed. Browser export was skipped by workflow design. | [Run 52510772350](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/52510772350), jobs [quality](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/52510772350/job/162455704788), [test](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/52510772350/job/162456031834), [build-budget](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/52510772350/job/162457001372), [a11y](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/52510772350/job/162457001495), [browser shard 1](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/52510772350/job/162457002883), [browser shard 2](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/52510772350/job/162457002776), [browser report](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/52510772350/job/162463799290), [e2e-smoke](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/52510772350/job/162464014781) |
| Local build, size, coverage and e2e checks, agent | Not run in `aura-spend/` | Working tree before documentation commit | DEFERRED per owner restriction to targeted local verification only. CI supplied the build, size, coverage and browser evidence. | none |

Deferred or unrun checks: local build, size, coverage and e2e runs remain unrun locally because the owner restricted local execution and authorized CI reruns instead. Physical device acceptance is UNRUN; browser acceptance came from CI at 360px and 390px.

Retries: CI run 52479678195 attempt 1 was blocked at `quality` by GitHub's billing or spending-limit annotation, so no job steps ran and logs are unavailable. Attempt 2 ran and exposed the week-view reload wait in the A1 test. No retry was needed in run 52510772350.

Runtime acceptance: CI executed the A1 browser spec at 360px and 390px. It verified that the save notice does not overlap the Next month arrow, an immediate Next month tap changes the month while preserving the entry, save Undo removes the entry, and Ledger delete Undo restores it. Day Detail row deletion uses the inline Undo in `day-copy.spec.ts`, which passed in CI.

## Blockers and next step

Unresolved: the temporary `continue-on-error` stopgaps remain in `.github/workflows/ci.yml`, `.github/workflows/e2e-comparison.yml` and `.github/workflows/nightly.yml`. Remove them and review artifact retention once the owner chooses the cleanup follow-up. A2 is uncommitted on its own branch and still needs rebase, commit, push, PR and CI after PR #74 merges. No code blocker remains for A1.

Recommended next step: after this documentation commit passes CI, merge PR #74 with the repository's squash merge, update the A1 roadmap line to `SHIPPED` with the merge commit and CI evidence, and check the Issue #73 A1 checkbox while keeping the umbrella issue open. Then rebase `feat/issue-73-a2-privacy-shield` onto the merged `main`, reconcile the A1 and A2 documentation edits, commit A2, push it and open its PR.

Authorization for that step: the owner conditionally approved PR #74 documentation publication, squash merge after green CI, the roadmap `SHIPPED` update and the A1 checkbox. Branch deletion, stopgap removal, artifact retention changes and A2 publication each need explicit approval.

Read next: [PR #74](https://github.com/Anupam-Sing-h/visual-spend-manager/pull/74), [Issue #73](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/73), [PREMIUM_UX_ROADMAP.md](roadmap/PREMIUM_UX_ROADMAP.md), [PRD.md](PRD.md) FR-SET-04, [TECH_STACK.md](TECH_STACK.md), [NoticeHost.tsx](../aura-spend/src/components/providers/NoticeHost.tsx), [noticeStore.ts](../aura-spend/src/lib/noticeStore.ts), [ci.yml](../.github/workflows/ci.yml), [e2e-comparison.yml](../.github/workflows/e2e-comparison.yml), and [nightly.yml](../.github/workflows/nightly.yml).
