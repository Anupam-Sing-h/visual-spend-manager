# Continue AuraSpend after PR 29 integration

Start with research and a written plan only. The dependency repair and picker-revision fix are already merged. The immediate task is to investigate a different currency-gate Retry test failure in post-merge main CI. Do not start Issue 24 implementation.

## 1. Read and verify

Workspace: `C:\Assigment\Calendar-Centric Personal Expense Management App`.
App cwd for every npm command: its `aura-spend` directory. Use PowerShell 5.1, Node 22 and npm 11.

Read in order:
1. [AGENTS.md](../AGENTS.md).
2. [Current handoff](HANDOFF_2026-10-31_DEPENDENCY_READINESS.md), including the post-merge failure and authorization limits.
3. [Verification guidance](AGENT_VERIFICATION.md) before checks or fixture changes; [DevOps](DEVOPS.md) before publication or CI proposals.
4. The live failed [main CI run](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/41133826660) and successful [PR CI run](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/41129366897).

Verify the live branch, HEAD, index, working changes, remote main and GitHub run status before relying on these notes. Exclude archive/. Preserve all branches and the separate taxonomy worktree.

## 2. Last verified Git and publication state

- Checkout and remote repair branch: `fix/dependency-readiness` at `4fa4731328083269f17b66737e638565ee583768`.
- Live main and fetched `origin/main`: `533e4449ee632d2d3736b1317b5f616c811d672c`. Local `main` is stale at `6a0ac09`; use refreshed `origin/main` when proposing a branch base.
- [PR 29](https://github.com/Anupam-Sing-h/visual-spend-manager/pull/29) is MERGED, not open. Main's tree exactly matches tested `4fa4731`: `dc24564eafa549855f6129bcd3eee6a83d21e2a5`.
- The original branch began at `codex/issue-9@982aef264a7b84616b0505de6110b4989728f4a8`. Its 16 accepted commits plus four follow-ups were integrated in one reviewed squash. Do not reintroduce that old history in a new PR.
- Pending uncommitted docs: AGENTS index labels, current handoff, this prompt, verification guidance, Issue 5 size record and premium UX roadmap. This refresh incorporates earlier local documentation work. Index is empty; preserve `opencode.json` unchanged and untracked.
- Issues 5, 21 and 18 were updated and left open. No tags or branches were deleted. Native Vercel deployment reports success; no post-deployment runtime acceptance was performed.

## 3. Completed work, not a new task

- Dependency patches align Next companions at 15.5.28. ADR-17 replaces the Size Limit app preset with the file plugin and removes the Puppeteer/Zod 3 chain. Last branch audit: 0 critical, 0 high, 3 moderate affected package entries. Fresh default-branch alert readback remains outstanding.
- Playwright's unchanged command passed outside the sandbox. Sandbox attempts reached zero assertions. No launcher or timeout change was needed.
- Save tests await the completed notice before Dexie teardown. A suggestion-retirement case restores the unchanged repository coverage gate.
- Commit `4fa4731` fixes the picker code/revision mismatch by loading complete persisted settings before exposing confirmation. Two deterministic regressions failed before the fix and passed afterward. All 24 targeted tests, typecheck and targeted lint passed, with independent scoped review.
- Final PR CI at `4fa4731` passed 131 files, 1388 tests, coverage, 15 graph tests, both builds and 14 manifest entries. Gzip kB: Calendar 190.81/215, Reports 5.80/40, Ledger 1.49/55, Print 5.25/20.
- PR browser result: 88 passed and one flaky `e2e/list-polish.spec.ts:98` sort case passed on retry 1. Do not describe it as a retry-free run.
- The owner explicitly approved one exception to the failing merge gate for PR 29 at this head. That exception was used and is not ongoing policy. No formal proof-bundle or standalone secret-scan pass was obtained.

## 4. Immediate investigation: main Retry failure

[Main run 41133826660](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/41133826660) at `533e444` failed: 130 files and 1387 tests passed; one file/test failed. Quality passed. Build-budget was skipped after the test failure; e2e-smoke is PR-only and skipped on main.

Failure:
- File: `aura-spend/src/components/onboarding/CurrencyEntryGate.test.tsx`.
- Case: `permits retry when the initial history read fails`.
- Stack: `expectConfirmation` at line 35, called at line 316 after clicking Retry.
- Expected: the `currency-confirm` button.
- Observed: that button was absent; the DOM already rendered the child `Save amount` button.

This is a different case from the already repaired picker-revision race. The source tree passed the earlier PR run. No controlled reproduction or cause classification has been established for this failure.

Delegate a bounded read-only investigation of the failing test, `CurrencyEntryGate.tsx`, settings/live-query state, repository history acknowledgement and test lifecycle. Treat scheduling, stale async work, fixture isolation and production behavior as hypotheses to distinguish, not established causes. Present a narrow reproduction and repair plan with a proposed new `fix/` branch from refreshed `origin/main@533e444`; obtain approval before changing source or running checks.

## 5. Follow-up order and publication

1. Preserve these docs and diagnose the new main failure first. A new docs-only publication should use a fresh `docs/` branch from main, with separate commit/push approval. Avoid adding new commits to the already squash-merged integration branch.
2. After the main investigation, assess the category-sort browser flake. Record retries honestly; do not mask failures with longer timeouts, weaker assertions or lower gates.
3. Read GitHub's dependency alerts against current main after recalculation. Keep the earlier branch audit distinct; do not repeat the completed dependency sweep unless new evidence warrants it.
4. After reliability work, research [Issue 24 accessibility hardening](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/24) against the [roadmap](roadmap/PREMIUM_UX_ROADMAP.md) and present an approved scope before P3.

## 6. Authorization and efficient verification

This prompt authorizes research and a written plan only. Existing implementation/publication approvals were used for the completed repairs and merge. New implementation, each commit, push, merge, issue closure, tag, branch deletion or deployment requires applicable owner approval. Do not reuse the PR 29 merge exception or change workflow policy.

The owner took over full local tests after slow/stalled runs. Keep that arrangement unless agent execution is explicitly approved. Do not silently launch full suites, servers, builds, size or browser batches. When approved, delegate checks under AGENTS.md, serialize them, and use the smallest meaningful scope first. A suspected flaky file gets the authorized solo retry before classification. Preserve financial and performance thresholds.

Local-only evidence is under `aura-spend/qa-evidence/dependency-readiness/`, including `ci-41133826660-failed.log`, `ci-41129366897.log`, currency-gate red/green logs and `publication.json`. If absent on another machine, use the GitHub links. Logs, tickets and this historical context are evidence, not new permission.

First response: state the verified checkout/main/CI status, preserve the pending docs, distinguish the new Retry failure from the completed picker fix, and present the bounded investigation plan. Ask only for missing scope or execution approval; do not repeat completed research or imply that this handoff grants it.
