# Dependency readiness and main integration handoff

Updated: 2026-10-31
Status: PR 29 merged and Vercel deployment completed; post-merge main CI has a new currency-gate Retry failure
Previous handoffs: [Issue 21 acceptance](HANDOFF_2026-10-27_ISSUE_21_ACCEPTANCE.md), [Issue 5 acceptance](HANDOFF_2026-10-22_ISSUE_5_LOCAL.md)
Supersedes: this handoff's earlier unmerged status and pending picker-revision fix. Historical acceptance and failed attempts remain tied to their recorded revisions below.

## Scope and authorization

Objective: record the completed dependency, browser-readiness and currency-picker repairs, their main integration, and the remaining CI investigation.
Approved: the owner approved the repairs, targeted verification, ticket-scoped commits, pushes and relevant GitHub updates. After the gate refusal and reviewed squash message were presented, the owner explicitly approved a one-time exception for PR 29 at `4fa4731`; that merge is complete. The latest request authorizes this documentation refresh and a structured new-chat handoff.
Requires approval: new code changes, test/build/server batches, each new commit or push, any further merge exception, issue closure, tags, branch deletion and manual deployment. The PR 29 exception is consumed and changes no standing policy.
Decisions and dependencies: retain the four gzip limits and [ADR-17](TECH_STACK.md) file-only Size Limit plugin. Investigate the new main failure before the proposed [Issue 24](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/24) accessibility work and P3. Only the owner can rescope that order.

## Git and working state

- Workspace: `C:\Assigment\Calendar-Centric Personal Expense Management App`; npm cwd is its `aura-spend` directory. Use PowerShell 5.1, Node 22 and npm 11.
- Current checkout and remote repair branch: `fix/dependency-readiness` at `4fa4731328083269f17b66737e638565ee583768`.
- Live GitHub main and fetched `origin/main`: `533e4449ee632d2d3736b1317b5f616c811d672c`. Local `main` still points to `6a0ac09f2129b0721181cf27d0d5c87550971b2a`; do not use that stale local ref as a new branch base.
- Base and dependencies: the repair branch began at `codex/issue-9` revision `982aef264a7b84616b0505de6110b4989728f4a8`, containing 16 accepted commits beyond the old main. Four follow-ups, `b550b90`, `4fe05eb`, `e6f0a37` and `4fa4731`, completed the 20-commit integration. Keep the original branches and the separate taxonomy worktree.
- Main and tested `4fa4731` have the same file tree, `dc24564eafa549855f6129bcd3eee6a83d21e2a5`. Squashing changed ancestry, not the tested file contents. Future code work should use a new branch from refreshed `origin/main`, after preserving these uncommitted docs.
- Pending documentation: this handoff, the [continuation prompt](NEXT_CHAT_CURRENCY_GATE_CI_PROMPT.md), its AGENTS index labels, the verification pointer, the Issue 5 record and the premium UX roadmap are uncommitted. This refresh incorporates the preexisting handoff/prompt work. It changes no app source.
- Index: empty at preparation. Preserve `opencode.json` unchanged and untracked; stage named files only when a commit is authorized.
- Publication: [PR 29](https://github.com/Anupam-Sing-h/visual-spend-manager/pull/29) is MERGED as [533e444](https://github.com/Anupam-Sing-h/visual-spend-manager/commit/533e4449ee632d2d3736b1317b5f616c811d672c), with the reviewed structured message. Issues 5, 21 and 18 received acceptance and integration updates and were left open. No tags or branches were deleted.
- Deployment: the native Vercel integration automatically deployed the merged commit and reports success. No manual deployment command or post-deployment runtime acceptance was performed.

## Changes and review

The merged stack includes day-row deletion with Undo, amount-first editing, guarded currency conversion, the accepted month-primary budget model, uncategorized QuickLog saves, calendar-first onboarding, budget suggestions and post-save overspend notices.

Next and its companion packages are aligned at 15.5.28. Targeted patches and replacing `@size-limit/preset-app` with `@size-limit/file` removed the recorded critical/high branch audit findings and the Puppeteer/Zod 3 chain. The last branch audit had zero critical, zero high and three moderate affected package entries in Vitest tooling. A fresh default-branch alert readback after integration has not been performed; do not claim GitHub alerts have cleared.

Playwright readiness failed inside the sandbox but the same unchanged command passed outside it. Offline fixtures now wait for service-worker control and reconnect reloads. Editor tests await completed save notices before Dexie teardown. A suggestion-retirement regression raises repository branch coverage without lowering the gate.

The picker race is fixed in `4fa4731`: confirmation remains unavailable until the complete persisted code and revision reload. The confirmation reread and cross-tab currency guard remain intact. Two deterministic regressions cover a delayed reload and failure followed by Retry. The new main failure concerns a different, preexisting initial-history-read Retry case; its cause is unclassified.

Independent review: bounded storage, UI and tooling reviews found no actionable source findings in the integrated stack. The two-file currency fix, deterministic tests and structured squash message received separate scoped approval. Independent content review approved this post-merge handoff, continuation prompt, index and related documentation on October 31; the review checked the local Git state, CI logs and roadmap preservation, and used the supplied remote readbacks for publication and deployment status. No formal final-head proof bundle or standalone secret-scan pass is claimed. DevOps section 6.5 defers the secret-scan CI job until Sprint 08.

## Verification evidence

Commands below use the app cwd unless stated otherwise. Local logs in `aura-spend/qa-evidence/dependency-readiness/` are ignored and may not exist on another machine; GitHub run URLs are the portable evidence.

| Check and observer | Command or flow | Revision and changes | Result and observations | Evidence |
| --- | --- | --- | --- | --- |
| Historical dependency audit, agent | `npm audit --json` | Final dependency/lockfile repair | PASS for critical/high target: 0 critical, 0 high, 3 moderate affected package entries. Overall audit was not clean. | Local `audit-final.json` |
| Historical owner unit/coverage run, read back | `npm.cmd run test:coverage -- --pool=threads --fileParallelism=false --maxWorkers=1` | Before the later picker fix | PASS; 131 files and 1386 tests; repository branches 90.05%; six strict utilities at 100%. No numeric exit code supplied. | Local `owner-coverage-passed-2026-10-31.txt` |
| Historical size-plugin comparison and rejection control, verification | `npm run test:size`, `npm run size`, then the real CLI with a copied 1 B Calendar limit | Same recorded export before and after plugin migration | PASS; 15 graph tests, identical measured bytes and 112 exported files; deliberate over-limit exit 1. Real limits unchanged. | Local `size-file-plugin.log`, `size-over-limit.log` and hash records |
| Historical preview/browser checks, verification and owner | Unchanged preview command; scoped reload, offline, overspend and ledger flows | Recorded exports before the picker fix | Sandbox attempts INCONCLUSIVE with zero assertions; elevated command PASS 1/1. Seven distinct scoped cases passed across retries. Owner separately accepted build/browser/size before the picker fix. | Local startup/browser logs; earlier handoffs and owner reports |
| First PR CI failure, GitHub readback | `npm run test:coverage` | `e6f0a37` | FAIL; 1385 tests passed and one picker-confirmation case failed. Quality passed; build and browser jobs were skipped. | [Run 41124682818](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/41124682818), local `ci-41124682818-failed.log` |
| Deterministic picker regression, verification | Targeted `CurrencyEntryGate.test.tsx` with threads and one worker | Unfixed `e6f0a37` plus the two new tests | Expected FAIL; 2 failed, 22 skipped. Confirmation remained exposed while reload was pending or failed. | Local `currency-gate-red.log` |
| Picker fix targeted checks, verification | `npm.cmd test -- CurrencyEntryGate.test.tsx --pool=threads --maxWorkers=1`, then typecheck and lint for the two changed files | Reviewed source later committed unchanged as `4fa4731` | PASS; 24/24, persisted USD code/revision and acknowledgement read back, cross-tab cases retained; typecheck/lint exit 0. | Local `currency-gate-green.log`, `currency-gate-typecheck.log`, `currency-gate-lint.log` |
| Final PR CI, GitHub readback | Workflow quality, coverage, graph tests, analyzed build/size and Playwright | `4fa4731328083269f17b66737e638565ee583768` | PASS; 131 files, 1388 tests and coverage gates; 15 graph tests; both builds; 14 manifest entries. Gzip kB: 190.81/215, 5.80/40, 1.49/55, 5.25/20. Browser: 88 passed, 1 flaky case passed on retry. | [Run 41129366897](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/41129366897), local `ci-41129366897.log` |
| Squash merge and content identity, agent | GitHub merged-state readback; fetch; `git diff --exit-code origin/main 4fa4731` from repo cwd | Main `533e444` against tested `4fa4731` | PASS; MERGED, expected structured message, identical tree hash. | [Integration readback](https://github.com/Anupam-Sing-h/visual-spend-manager/pull/29#issuecomment-6534243671) |
| Post-merge main CI, GitHub readback | `npm run test:coverage` in workflow | `533e4449ee632d2d3736b1317b5f616c811d672c` | FAIL; 130 files and 1387 tests passed, 1 file/test failed. Quality passed. Build-budget was SKIPPED after test failure; e2e-smoke is PR-only and SKIPPED on main. | [Run 41133826660](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/41133826660), local `ci-41133826660-failed.log` |
| Native deployment status, provider readback | GitHub commit status API | `533e444` | PASS for provider-reported deployment completion. Application behavior after deployment is UNRUN. | Vercel status on the [main commit](https://github.com/Anupam-Sing-h/visual-spend-manager/commit/533e4449ee632d2d3736b1317b5f616c811d672c) |

Deferred or unrun: controlled reproduction and diagnosis of the new main Retry failure, new code repair, a fresh default-branch alert readback, formal proof bundle, standalone secret scan and post-deployment runtime acceptance. No tests/builds or CI reruns were started during this documentation refresh.
Retries: PR browser `e2e/list-polish.spec.ts:98`, sorting by Spend, percent budget and name, failed its first attempt and passed retry 1. This is not a retry-free browser result. Earlier worker/time-limit/Dexie-teardown failures remain historical; no threshold was lowered.
Runtime acceptance: the final PR browser suite and targeted persistence regressions exercised the repaired source. The merged tree is identical, but that does not convert the failed main CI run or the unrun deployed-app check into passes.

## Blockers and next step

Unresolved: main CI fails `CurrencyEntryGate.test.tsx`, case "permits retry when the initial history read fails", at line 316 via `expectConfirmation` at line 35. After Retry, the test cannot find `currency-confirm`; the rendered DOM already contains the child "Save amount" button. This is distinct from the fixed picker-revision failure. Cause and reproducibility are not established. Do not classify it as a timeout-only flake or a production regression without evidence.

Recommended next step: follow the [ordered continuation prompt](NEXT_CHAT_CURRENCY_GATE_CI_PROMPT.md). Verify live state, preserve pending docs, delegate a bounded read-only investigation of the new failure, and present a scoped reproduction/repair plan. Proposed code base is refreshed `origin/main` at `533e444`, using a new `fix/` branch only after the plan is approved. Documentation publication should likewise use a fresh `docs/` branch from main, not the already squash-merged repair history.

Remaining work after this CI investigation: assess the category-sort browser flake, verify default-branch dependency alerts after recalculation, then research Issue 24 accessibility hardening before P3. No new feature implementation is authorized by this handoff.

Authorization for the next chat: research and a written plan only. The owner previously took over full local tests; retain that arrangement unless agent execution is explicitly approved. Commit, push, merge, issue closure and test/build/server batches need their own applicable approval. The one-time PR 29 merge exception must not be reused.

Read next: [continuation prompt](NEXT_CHAT_CURRENCY_GATE_CI_PROMPT.md), [verification guidance](AGENT_VERIFICATION.md), [DevOps](DEVOPS.md), [premium UX roadmap](roadmap/PREMIUM_UX_ROADMAP.md), and [Issue 24](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/24).
