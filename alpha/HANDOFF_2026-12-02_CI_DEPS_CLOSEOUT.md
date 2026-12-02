# CI sharding, Dependabot #59/#60, and Issue #56 soak closeout handoff

Updated: 2026-12-02 18:35 +05:30
Status: accepted; PRs #60, #61, and #62 merged to main at effbb6d, Dependabot alerts #59 and #60 fixed, and deferred Issue #56 repeat browser check passed
Previous handoff: [2026-12-02 seed handoff](HANDOFF_2026-12-02_ISSUE_56_SEED.md)
Supersedes: [2026-12-02 seed handoff](HANDOFF_2026-12-02_ISSUE_56_SEED.md) for the deferred Issue #56 repeat browser check, merged-branch cleanup, and default-branch alert status only. The seed handoff remains the record for Issue #56 implementation and PR #58.

## Scope and authorization

Objective: close out the Issue #57 partial-rerun CI fix, the Dependabot #59 and #60 dependency patches, merged branch cleanup, and the deferred Issue #56 repeated browser verification.

Approved for PR #60, #61, and #62 work: implementation, verification, commits, pushes, squash merges onto `main`, and closing Issue #57. The owner approved closing out PR #62, running local and remote cleanup for the merged branches and Dependabot #59 worktrees, and executing the deferred `list-polish` `--repeat-each=3` build and E2E batch on 2026-12-02.

Approved for docs: creating `docs/ci-deps-closeout` from `origin/main` at `effbb6d` and drafting the closeout documentation on 2026-12-02.

Requires approval: committing, pushing, opening a PR for, or merging this docs branch, and starting research or implementation on any open issue.

Decisions and dependencies: PR #61 and PR #62 resolved `cross-spawn` and `ws` strictly inside `aura-spend/package-lock.json` because existing semver ranges allowed the patched versions, avoiding `package.json` edits, `overrides`, and new ADR rows. For `sharded` and `shards-build`, the Issue #57 fix keeps earlier passing shard artifacts on partial workflow reruns by selecting the latest shard artifact per shard up to the current `github.run_attempt` and requiring it to be non-expired.

## Git and working state

- Workspace and branch: `C:\Assigment\Calendar-Centric Personal Expense Management App`, npm cwd `aura-spend`, PowerShell 5.1, Node 22, npm 11, branch `docs/ci-deps-closeout`.
- HEAD: `effbb6dcdca848c05514e6e0ef27d2345d5130c6` at preparation. These doc edits are uncommitted.
- Base and dependencies: branched from `origin/main` at `effbb6d`, squash of PR #62 on top of `a017284` from PR #61 and `b69a10a` from PR #60.
- Changes: uncommitted updates in `AGENTS.md`, `alpha/DEVOPS.md`, `alpha/TECH_STACK.md`, `alpha/roadmap/PREMIUM_UX_ROADMAP.md`, and this new handoff. Preserved untouched: `opencode.json` untracked, `docs/issue-56-closeout`, `proof/58`, `qa-evidence/offline-verification/base`, and the three external worktrees at `C:/Assigment/aura-sp-04`, `C:/Assigment/aura-sp-56-base`, and `C:/Assigment/aura-sp-currency-retry`.
- Index: empty at preparation.
- Publication:
  - [PR #60](https://github.com/Anupam-Sing-h/visual-spend-manager/pull/60) merged to `main` as `b69a10a` at `2026-12-02T07:11:01Z`, and [Issue #57](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/57) closed at `2026-12-02T07:31:31Z`.
  - [PR #61](https://github.com/Anupam-Sing-h/visual-spend-manager/pull/61) merged to `main` as `a017284` at `2026-12-02T08:55:48Z`, and Dependabot alert #59 cleared to `fixed` at `2026-12-02T09:25:54Z`.
  - [PR #62](https://github.com/Anupam-Sing-h/visual-spend-manager/pull/62) merged to `main` as `effbb6d` at `2026-12-02T11:51:59Z`, and Dependabot alert [#60](https://github.com/Anupam-Sing-h/visual-spend-manager/security/dependabot/60) cleared to `fixed` at `2026-12-02T12:30:03Z` with 0 open repository alerts remaining.
  - The cleanup fast-forwarded local `main` from `0a4d7df` to `effbb6d`, removed `qa-evidence/dependabot-59` and `qa-evidence/dependabot-59-base`, and deleted merged branches `fix/dependabot-59-cross-spawn`, `fix/dependabot-60-ws`, `fix/issue-56-seed-taxonomy-atomic`, and `fix/issue-57-partial-e2e-reruns` locally and on `origin`.
  - This docs branch is local and uncommitted at preparation, with no PR or Vercel action triggered for docs.

## Changes and review

- [`.github/workflows/e2e-comparison.yml`](../.github/workflows/e2e-comparison.yml), [`.github/workflows/ci.yml`](../.github/workflows/ci.yml), [`.github/workflows/nightly.yml`](../.github/workflows/nightly.yml), [`select-e2e-shard-artifacts.mjs`](../aura-spend/scripts/select-e2e-shard-artifacts.mjs), and [`select-e2e-shard-artifacts.test.mjs`](../aura-spend/scripts/select-e2e-shard-artifacts.test.mjs): PR #60 selects the latest shard artifact per shard up to `github.run_attempt`, requires it to be non-expired, and downloads artifacts by ID so partial reruns retain passing shards for `sharded` and `shards-build`.
- [`aura-spend/package-lock.json`](../aura-spend/package-lock.json): PR #61 updated `cross-spawn` from `7.0.6` to `7.1.2`, and PR #62 updated `ws` from `7.5.13` under `webpack-bundle-analyzer` to `7.5.14` hoisted at `node_modules/ws`.
- [`alpha/DEVOPS.md`](DEVOPS.md), [`alpha/TECH_STACK.md`](TECH_STACK.md), [`alpha/roadmap/PREMIUM_UX_ROADMAP.md`](roadmap/PREMIUM_UX_ROADMAP.md), [`AGENTS.md`](../AGENTS.md), and this handoff: closeout documentation updates on `docs/ci-deps-closeout`.

Independent review: an independent source reviewer checked PR #60 (`e6986d8`, 0 blocking findings), an independent reviewer checked PR #61 (`4d39413`, 0 blocking findings), and `kaddu-reviewer` checked PR #62 (`c4c159d`, `PASS WITH NOTES`, 0 blocking findings) before merge. For this docs diff, an initial `kaddu-reviewer` pass returned 0 blocking and 3 should-fix findings on artifact expiry wording, `DEVOPS.md` §6.2 placement, and PR #60 attribution; all findings are addressed and submitted for scoped re-verification.

## Verification evidence

| Check and observer | Command or manual flow, with cwd | Revision and working changes | Result and observed counts or behavior | Evidence |
| --- | --- | --- | --- | --- |
| PR #60 CI, GitHub readback | `quality`, `test`, `build-budget`, two browser shards, report, `a11y`, `e2e-smoke`, Vercel | `e6986d8`, merged later as `b69a10a`; partial rerun on shard 1 | PASS; shard 2 completed `2026-12-01T23:25:19Z`, shard 1 reran `2026-12-02T06:26:46Z`, `browser / report` merged both and verified 122 tests | [Run 46766372614](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/46766372614) |
| PR #61 CI, GitHub readback | full PR workflow | `4d39413` | PASS; all 8 active CI jobs and Vercel succeeded; `browser / export` skipped by policy | [Run 46840264614](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/46840264614) |
| PR #62 dependency and quality checks, agent and delegated `flash` verifier | `npm ci`, `npm ls ws --all`, `npm ls cross-spawn --all`, `npm audit --json`, `npm run typecheck`, `npm run lint` in `aura-spend` | `c4c159d` pre-commit tree | PASS; `ws@7.5.14`, `cross-spawn@7.1.2`, 0 vulnerabilities across 705 dependencies, 0 typecheck diagnostics, 0 lint errors or warnings; unsandboxed after sandboxed `mkdir`, network, and ACL errors | terminal output, no retained artifact |
| PR #62 CI, GitHub readback | full PR workflow | `c4c159d` | PASS; all 8 active CI jobs and Vercel succeeded; `browser / export` skipped by policy | [Run 46858197628](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/46858197628) |
| Main CI for #57, #59, and #60, GitHub readback | push-triggered `quality`, `test`, `build-budget` | `b69a10a`, `a017284`, `effbb6d` | PASS on all three commits; `browser`, `a11y`, and `e2e-smoke` skipped by push policy | [Run 46830574714](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/46830574714), [Run 46845930993](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/46845930993), [Run 46875418832](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/46875418832) |
| Analyzed build and size gate, delegated `flash` verifier and agent readback | clean `.next` and `out`, `npm run analyze`, manifest count check, `npm run size` in `aura-spend` | `effbb6d` | PASS; 15 of 15 static pages, 14 manifest entries, `client.html`, `edge.html`, and `nodejs.html` generated; Calendar `190,796` B of `215 KB`, Reports `5,801` B of `40 KB`, Ledger `1,494` B of `55 KB`, Print `5,259` B of `20 KB` gzipped | `aura-spend/.next/size-attribution.json` and `aura-spend/.next/analyze/` |
| Issue #56 soak check, delegated `flash` verifier | `npm run e2e '--' e2e/list-polish.spec.ts --repeat-each=3` in `aura-spend` | `effbb6d` | PASS; 21 of 21 passed in `1.9m` with 1 worker, 0 failed, 0 skipped, 0 flaky, 0 retries; ran unsandboxed after sandboxed `Access is denied` | terminal output, no retained artifact |
| Dependabot alert recalculation, agent readback | `gh api repos/:owner/:repo/dependabot/alerts/60` and `?state=open` | `effbb6d` | PASS; alert #60 `fixed` at `2026-12-02T12:30:03Z`, alert #59 `fixed` at `2026-12-02T09:25:54Z`, 0 open alerts | GitHub API readback |

Deferred or unrun checks: standalone `gitleaks`, `.proof/` bundle generation, and a local docs-only `typecheck`, `lint`, or build rerun were UNRUN. Post-deployment production Vercel runtime smoke was UNRUN.

Retries: none across the PR #62 CI run, the three `main` CI runs, or the 21-case `list-polish` repeat batch. The agent and delegated verifier retried affected commands outside the Windows sandbox where sandbox ACLs or network rules blocked `npm`, `gh`, `git`, or Playwright execution.

Runtime acceptance: PR #60 exercised partial shard rerun recovery in GitHub Actions. PR #62 exercised static bundle analysis and the full PR Playwright and a11y suites in CI. Locally on `effbb6d`, `npm run analyze` generated all three static analyzer HTML reports using `ws@7.5.14`, and `e2e/list-polish.spec.ts` passed 21 consecutive first-attempt runs across 3 repeats against that static export.

## Blockers and next step

Unresolved: none functional on `main`. Ten product or QA issues remain open in GitHub: `#5`, `#11`, `#17`, `#18`, `#20`, `#21`, `#22`, `#23`, `#26`, and `#27`. Issue `#17` is a standalone Reports tooltip bug, while several older issues already have merged implementations on `main` awaiting triage.

Recommended next step: delegate scoped research on [Issue #17](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/17) across `aura-spend/src/components/reports/OverviewSection.tsx`, `CategoriesSection.tsx`, `TrendsSection.tsx`, and any shared chart helpers; accept a written plan defining locale-aware month-day labels and uniform zero-day behavior across all charts while preserving existing accessibility summaries.

Authorization for that step: requires explicit owner approval for committing, pushing, and merging this docs branch, and separate approval before starting research or code changes on any open issue.

Read next: [DEVOPS §6.2](DEVOPS.md#62-nightlyyml--scheduled-evidence-generator), [TECH_STACK §23](TECH_STACK.md#23-cross-references--changelog), [P1-08](roadmap/PREMIUM_UX_ROADMAP.md), [Issue #56 seed handoff](HANDOFF_2026-12-02_ISSUE_56_SEED.md), and [Issue #17](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/17).
