# Issue #25 continuation prompt

Updated: 2026-11-19. Copy the prompt below into a fresh chat.

---

Continue AuraSpend in:
`C:\Assigment\Calendar-Centric Personal Expense Management App`

Research [Issue #25: Shard the e2e suite before it becomes the bottleneck](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/25). Keep responses token efficient.

Read `AGENTS.md`, then:

1. [Current integration handoff](HANDOFF_2026-11-18_OFFLINE_PR.md).
2. [Verification guidance](AGENT_VERIFICATION.md).
3. [DevOps specification](DEVOPS.md), relevant CI and Nightly requirements.
4. `.github/workflows/ci.yml`, `.github/workflows/nightly.yml`, `aura-spend/playwright.config.ts` and `aura-spend/package.json`.

Scope: research and a written plan only. Verify live Git state, Issue #25 and its comments, recent workflow results and current timings first. Preserve all pending documents, existing worktrees and unchanged/untracked `opencode.json`. Issue #26 remains separate documentation work; Issue #24 stays excluded.

Last verified state, to recheck:

- Checkout `fix/deployed-offline-routing` at `45d8316ebf6963af5d69128a8b1184369af535cb`; documentation is pending and the index is empty.
- PR #33 is merged as `a659fb7bb4bbac58b164007b397044c5a5b60a51`. Local main and origin/main match that commit, whose file tree matches the tested feature head.
- Main CI `44292169297`, attempt 2, passed quality, 131 files / 1392 unit tests, coverage, graph tests, build and size gates. Main browser execution was skipped by policy.
- PR CI `44286443872` passed 90 browser tests in about 8.6 minutes. The issue's older 71-test / 6.5-minute baseline is historical. Recheck the latest run rather than treating either count as permanent.
- Playwright currently has `workers: 1` and `fullyParallel: false`. The PR job called e2e-smoke runs `npm run e2e`, which invokes the full Playwright command. Nightly also runs the full suite. Neither workflow currently specifies shards.
- The historical queued duplicate GitHub job remains in attempt 1; the current successful attempt has one test entry. It is separate from application flakiness. The PR #33 one-time merge exception is consumed.

Delegate bounded, read-only research into suite isolation, slow files and current CI/Nightly dependencies. Consult official Playwright documentation for the installed version's sharding and report-merging behavior. Use retained logs and static inspection during this phase; obtain approval before new test execution or benchmarks.

Present a scoped proposal covering:

- A measured baseline that separates queue, installation, build and browser-test time, plus retries and existing flakes. Describe how the approved comparison will use equivalent source revisions and test selection.
- A small initial shard count, such as two, compared with increasing workers. Check file-level scheduling under `fullyParallel: false`, uneven test-file durations, browser storage isolation and concurrency costs. Keep local unit/coverage execution with the owner.
- How all shards use a validated export of the same source, preserve size/manifest checks, avoid shared local output/server conflicts and retain each shard's reports and traces. Evaluate build reuse against repeated builds rather than assuming it is safe or faster.
- How to merge reports, fail on any failed or missing shard, and prove that every expected test is assigned to exactly one shard, with retries reported separately. Preserve existing assertions, coverage and retry limits. A PR-smoke/Nightly split is a separate scope decision requiring explicit approval.
- A realistic runtime target, runner-minute tradeoffs, comparison evidence, rollback steps and CI documentation updates. Fewer tests, extra retries or relaxed timeouts do not establish the issue's acceptance.

Acceptance: materially lower full-suite wall time with identical test coverage, flake rate no worse within the agreed measured sample, complete failure artifacts and updated CI documentation. Do not promise that sharding eliminates flakes or fixes GitHub's historical orphaned job.

For later approved implementation, propose `perf/issue-25-e2e-sharding` from refreshed `origin/main`, currently `a659fb7`, with PR #33 already integrated. State the live base and dependencies before creating the branch. Prefer runner/configuration changes and flag any required spec rewrite as a scope change.

Finish with the written plan, unresolved decisions and an approval request. This prompt authorizes no implementation, local test/build/server/size/e2e batch, CI rerun or Nightly dispatch. Commit, amend, push, merge, branch deletion and issue closure each require explicit authorization. Preserve the owner's full-local-testing arrangement and obtain independent review before integration.
