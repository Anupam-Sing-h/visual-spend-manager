# Dependency and browser readiness handoff

Updated: 2026-10-31
Status: accepted locally; authorized publication is in progress
Previous handoffs: [Issue 21 acceptance](HANDOFF_2026-10-27_ISSUE_21_ACCEPTANCE.md), [Issue 5 acceptance](HANDOFF_2026-10-22_ISSUE_5_LOCAL.md)
Supersedes: their unresolved browser-readiness status and pending local verification. Historical evidence remains tied to its recorded revision.

## Scope and authorization

Objective: check dependency alerts against the feature branch, diagnose Playwright readiness, and publish the approved repairs with their dependencies.
Approved: the owner approved implementation and verification after the research plan. On October 31, the owner accepted the current build, browser and size checks and authorized commits, merge, push and GitHub issue updates.
Requires approval: issue closure, deployment, tags, branch deletion and new feature implementation. The standing merge-check rule still applies.
Decisions and dependencies: preserve the four gzip limits. [ADR-17](TECH_STACK.md) records the approved file-only Size Limit plugin. Issue 24 remains the recommended next feature before P3, with research and a plan required first.

## Git and working state

- Workspace and branch: this repository, `fix/dependency-readiness`.
- Source HEAD at preparation: `4fe05ebc333bf45bc64d229a7d1ae387ea3f33f3`.
- Base and dependencies: created from `codex/issue-9` at `982aef264a7b84616b0505de6110b4989728f4a8`. That base includes 16 accepted commits beyond `main`, covering Issues 9, 11, 28, 19, 12, 14, 13, 18, 21 and 5 plus verification documentation. Preserve their feature branches and the separate taxonomy worktree.
- Changes: `b550b90908f768a2da615952c443c247c34eb9c4` adds the Issue 18 retirement test; `4fe05ebc333bf45bc64d229a7d1ae387ea3f33f3` adds Issue 21 save-completion waits and the ledger browser case. Dependency, size-plugin, offline-fixture and current handoff changes remain uncommitted at preparation.
- Index: empty before preparing this handoff. Stage named files only. Preserve `opencode.json` unchanged and untracked.
- Publication: the two new commits are local at preparation. The repair commit, push, PR and main integration are pending. No deployment or issue closure occurred. Read back final publication SHAs and URLs in GitHub and the chat; this document cannot contain its own final commit SHA.

## Changes and review

Next and its companion packages are aligned at 15.5.28. Targeted dependency patches and scoped overrides remove the current critical/high audit findings. Replacing `@size-limit/preset-app` with `@size-limit/file` removes the Puppeteer and vulnerable Zod 3 chain while preserving byte gates. Three moderate affected package entries remain in Vitest tooling.

Playwright's unchanged preview command passed outside the sandbox after polling timed out inside it. The observed blocker was environment reachability; no launcher or timeout change was needed. Offline fixtures now wait for actual service-worker control and reconnect reloads. Editor tests await the post-save notice before Dexie teardown. The new storage test verifies that deleting an offer's supporting expenses retires it without creating a budget. Production feature logic and coverage/performance thresholds are unchanged by this repair.

Independent review: the repair and each fixture correction received scoped reviews with no actionable findings. Fresh integration reviews inspected storage/financial invariants, UI save/currency/drawer interactions, and tooling/CI changes against `origin/main`, with no actionable findings. These bounded source reviews are separate from runtime acceptance. DevOps section 6.5 defers the standalone secret-scan job until Sprint 08; it was not introduced for this repair. Independent content review approved this handoff and its index pointer before commit.

## Verification evidence

Commands below used the app directory unless stated otherwise. The tested source was `982aef2` plus the reviewed repair files, now partly committed as described above. The remaining repair commit changes no tested source content.

| Check and observer | Command or manual flow | Revision and working changes | Result and observed counts or behavior | Evidence |
| --- | --- | --- | --- | --- |
| Dependency audit, agent | `npm audit --json` after the approved patches | Final package and lockfile changes | PASS for the scoped critical/high target: 0 critical, 0 high, 3 moderate package entries. The overall audit is not clean. | Local-only `aura-spend/qa-evidence/dependency-readiness/audit-final.json` |
| Typecheck and lint, verification | `npm run typecheck`, then `npm run lint` | Reviewed repair tree | PASS; one existing unused `CurrencyRate` warning remains. | Local-only verification logs |
| Full unit and coverage, owner-reported and read back | `npm.cmd run test:coverage -- --pool=threads --fileParallelism=false --maxWorkers=1` | All final repair source files | PASS; 131 files and 1386 tests. Repository branch coverage 90.05%, 326/362, meets 90%. Six strict utility gates remain at 100%. No coverage errors or unhandled errors appear in the supplied report; no numeric exit code was supplied. | Local-only `owner-coverage-passed-2026-10-31.txt` and matching LCOV |
| Build and manifest, verification | `npm run analyze`, then manifest/export readback | Patched dependencies before the file-plugin migration | PASS; 14 manifest entries. | Local-only `analyze.log`, `manifest-validation.txt` |
| Size regression and gates, verification | `npm run test:size`, then `npm run size` | File-plugin migration on the same exported files | PASS; 15 graph tests. Calendar 190.83/215, Reports 5.80/40, Ledger 1.49/55, Print 5.25/20 kB gzip. | Local-only `size-file-plugin.log` |
| Size rejection control, verification | Actual Size Limit CLI with copied route config and Calendar limit changed to 1 B | Same export and unchanged real config | PASS; expected size-exceeded exit 1. Other routes pass; all 112 exported files remain identical across the plugin comparison. | Local-only `size-over-limit.log` and hash records |
| Preview readiness, verification | Same Playwright overspend command inside and outside the sandbox | Patched repair tree | Inside: INCONCLUSIVE, zero assertions. Outside: PASS, 1/1 with normal server cleanup. | Local-only baseline startup logs |
| Scoped browser acceptance, verification | Route graph/reload, offline persistence, reconnect, QuickLog overspend and ledger edit flows | Recorded browser-tested export and corrected fixtures | PASS for seven distinct cases across the initial run and scoped retries. Ledger saves 5, edits to 20, shows one 10-over notice, and retains one 20 row after reload. | Local-only browser logs/results and export hashes |
| Current build/browser/size acceptance, owner-reported | Owner stated: "i have checked : build/browser/size holds as required!" | Current local source and export; export differs from the earlier recorded browser artifact | PASS reported by owner on October 31. No new raw build/browser/size logs or counts were supplied. | Owner message in this chat |

Deferred or unrun checks: no new full browser-suite pass is inferred from the seven scoped cases or the owner's general acceptance. GitHub CI and merge readiness remain pending publication. Local QA logs are ignored artifacts and are not committed.
Retries: the initial browser batch passed five of seven cases; scoped fixture corrections then passed the two remaining cases. Early unit runs hit a render-time limit, Dexie teardown rejection, worker startup timeout and repository branch undercoverage. Save-completion waits and the retirement test preceded the final complete owner run. No threshold was lowered.
Runtime acceptance: the scoped browser flows were exercised and read back. The owner separately accepted the current build, browser and size behavior. Source hashes matched the final owner-tested repair files before committing.

## Blockers and next step

Unresolved: no local implementation blocker. Publication must respect live CI and the standing merge-check rule. GitHub's default-branch alerts may remain until main integration and GitHub recalculation; the branch audit does not close them.
Recommended next step: finish the ticket-scoped repair commit, push the branch, open a squash PR with the accepted dependency stack, update Issues 5, 21 and 18, and read back CI and merge-check results.
Authorization for that step: commits, push, merge and relevant GitHub updates are approved. Issue closure and deployment are not approved. If the merge gate refuses agent merging, leave a concrete PR for the owner and report the exact restriction.
Read next: [verification guidance](AGENT_VERIFICATION.md), [DevOps](DEVOPS.md), [budget ADR](adr/ADR-001-budget-model.md), [premium UX roadmap](roadmap/PREMIUM_UX_ROADMAP.md), [Issue 24](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/24).
