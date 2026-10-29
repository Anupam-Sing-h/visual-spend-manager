# Issue 21 acceptance handoff

Updated: 2026-10-29
Status: local implementation, acceptance pending
Previous handoff: [Issue 21 local closeout](HANDOFF_2026-10-22_ISSUE_21_LOCAL.md)
Supersedes: the previous issue 21 handoff's verification status. The [issue 5 handoff](HANDOFF_2026-10-22_ISSUE_5_LOCAL.md) retains its separate browser-acceptance record.

## Scope and authorization

Objective: resolve the two issue 21 test failures and record acceptance evidence.
Approved: investigation, the local fast-save repair and tests, a fresh build and scoped browser checks, the onboarding test change, documentation, a GitHub issue update, and the local issue 21 repair commit.
Requires approval: each commit, push, merge, issue closure, new feature implementation, and any new build or browser batch.
Decisions and dependencies: issue 21 saves without confirmation and reports a crossing after save; the accepted [budget ADR](adr/ADR-001-budget-model.md) defines category rollup.

## Git and working state

- Workspace and branch: this repository, `codex/issue-9`.
- HEAD: `e642a3e9782bbdb5151207e45c1c2f814cadbce7`.
- Base and dependencies: issue 21 implementation `249cc79e68f8719c73b6d330ec2c7c8c4dd47f83`, followed by issue 5 repair `2bf70ef`.
- Changes: the issue 21 repair and its tests are committed in `e642a3e`. The onboarding browser-test fix is uncommitted and is not available on another machine until separately committed and pushed. This handoff and the documentation index are being prepared for a documentation commit. Preserve untracked `opencode.json`.
- Index: empty at inspection.
- Publication: before the documentation push, local `codex/issue-9` contained `e642a3e` and the remote branch was observed at `2bf70ef`; verify the remote again when resuming. No main integration, deployment or issue closure was authorized. GitHub issue 21 was last observed open with a [progress comment](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/21#issuecomment-6441835982).

## Changes and review

The [projection test](../aura-spend/src/utils/overspendProjection.test.ts) now expects both parent and child crossings. The [editor](../aura-spend/src/components/drawers/TransactionEditSheet.tsx) passes the guarded save's currency to the notice, including before live settings load; the [binding hook](../aura-spend/src/hooks/useCurrencyDraftRepository.ts) provides that context. The [onboarding test](../aura-spend/e2e/onboarding.spec.ts) waits for month navigation before reading the heading and before checking the next month. Independent review of the final issue 21 code and onboarding test found no actionable findings. Documentation review is recorded separately in the session.

## Verification evidence

| Check and observer | Command or manual flow, with cwd | Revision and working changes | Result and observed counts or behavior | Evidence |
| --- | --- | --- | --- | --- |
| Focused checks, agent | From `aura-spend/`: `npm run typecheck`, `npm run lint`, then `npm test -- src/utils/overspendProjection.test.ts`, `npm test -- src/components/drawers/TransactionEditSheet.test.tsx`, `npm test -- src/lib/overspendNotice.test.ts`, `npm test -- src/components/drawers/QuickLogDrawer.test.tsx`, and `npm test -- src/components/onboarding/CurrencyEntryGate.test.tsx` | `2bf70ef` with uncommitted issue 21 repair | PASS; 22/22, 20/20, 9/9, 25/25 and 22/22 respectively. Lint has one existing unused-type warning. | Session output; currency gate passed on solo retry. |
| Build and size, agent | `npm run build`, manifest readback and `npm run size` from `aura-spend/` | `2bf70ef` with uncommitted issue 21 repair | PASS; 14 manifest entries and four size gates. | Session output. |
| Full build, tests and size, owner | Owner-reported full runs from `aura-spend/`; exact unit counts not supplied | Owner's local working tree; issue 21 repair present, before the onboarding test change | PASS reported by owner. | Owner report in chat; no retained log supplied. |
| Full browser suite, owner | `npm run e2e` from `aura-spend/` | Before the onboarding test change | 87 passed; one onboarding case was flaky and passed on retry. | Owner report in chat. |
| Onboarding browser case, owner | `npx.cmd playwright test onboarding.spec.ts --grep "optional budget management saves only the viewed month" --repeat-each=5 --retries=0` from `aura-spend/` | `2bf70ef` with uncommitted issue 21 repair and onboarding test change | PASS, 5/5. The test reads back the viewed month and budget after reload. | Owner report in chat. |
| Issue 21 browser check, agent | `npm run e2e -- overspend-confirm.spec.ts` from `aura-spend/` | Fresh export with uncommitted issue 21 repair | INCONCLUSIVE; server readiness did not complete, zero assertions ran. | Session output. |

Deferred or unrun checks: browser proof of the affected ledger-edit advisory and a full browser run after the onboarding test change; committed-head proof.
Retries: currency-gate solo retry passed after one timing failure; the owner reran the onboarding case 5/5 after the test fix. The agent's browser server attempts did not reach test execution.
Runtime acceptance: the owner-observed onboarding flow passed. The reported full browser run predates the onboarding test change; no browser observation of the repaired fast-save ledger notice is recorded.

## Blockers and next step

Unresolved: issue 21 fast-save ledger notice lacks browser acceptance; issue 5 browser acceptance is not established by the evidence recorded here. The onboarding test fix remains uncommitted and local to the original machine.
Recommended next step: verify the affected ledger save and read the notice and saved transaction after reload. Handle the onboarding test change as a separate commit.
Authorization for that step: explicit approval is still required for the onboarding commit and any new browser batch.
Read next: [PRD](PRD.md), [budget ADR](adr/ADR-001-budget-model.md), [premium UX roadmap](roadmap/PREMIUM_UX_ROADMAP.md), [verification guidance](AGENT_VERIFICATION.md).
