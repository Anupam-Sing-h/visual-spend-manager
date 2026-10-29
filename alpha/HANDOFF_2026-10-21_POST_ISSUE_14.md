# AuraSpend handoff after issue #14

Updated 2026-10-21. Read root `AGENTS.md` first. Verify the live checkout before acting.

## Current state

- Branch: local `codex/issue-9`, HEAD `16b268b` (`feat(budget): unify month and category targets (#14; extends #19, ADR-001)`).
- `feat/issue-14-budget-model` is preserved at the same SHA after a fast-forward into `codex/issue-9` from `f9f74eb`. The local stack now runs #9 → #11 → #28 → #19 → #12 → #14.
- GitHub [#14](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/14) is CLOSED with a [closeout comment](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/14#issuecomment-6311863720). The comment records local-only status and the e2e caveat.
- The commit is local only. No push, no merge to `main`, no deployment. `main` remains off-limits; its last recorded SHA is `6a0ac09`.
- `opencode.json` is unchanged and untracked. The auto-stager has acted before; verify the index before any commit. Session, handoff, and roadmap refreshes are uncommitted.

## Evidence

- typecheck PASS; lint PASS (0 errors; one pre-existing unused-import warning in the #28 money test).
- Serial units: 124 files / 1216 tests PASS.
- Static export: 14 manifest page entries.
- Size: calendar 213.12/215, reports 5.82/40, ledger 14.52/55, print 5.84/20 kB gzip.
- E2E: 74/75 passed. The sole failure was a strict-mode Undo locator in `timeline-copy.spec.ts`; scoping it to the "Expense deleted" toast passed 2/2. The full e2e suite was not re-run after that fix by owner instruction.
- Gate-driven fixes in the commit: fast-save currency binding race in `useCurrencyDraftRepository`, plus stale #28, onboarding, and Undo fixtures.

## Next issue

[#13: Re-think new-user onboarding approach](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/13) is the recommendation. It is now unblocked by ADR-001/#14 and decides how the month budget is introduced, which gates #18's actuals-based proposal. #21 is the contained alternative if a feature is preferred over another decision ticket.

- Branch proposal: `feat/issue-13-onboarding` from `codex/issue-9@16b268b`. Do not create or switch before approval.
- The ready-to-share next-chat prompt is `NEXT_CHAT_ISSUE_13_PROMPT.md`. It authorizes read-only research and a written plan only.

## How to work forward

1. Verify branch, HEAD, worktrees, index, and untracked files. Read current #13 and #18 from GitHub. Read PRD, TECH_STACK, DEVOPS, ADR-001, and the roadmap in precedence order. Keep `archive/` unopened.
2. Research existing onboarding, the ghost budget card, KPI/budget entry points, and the #18 dependency. Return an acceptance map, affected files, conflicts with #12/#14, and a direction recommendation.
3. Present a written plan in chat. Ask approval questions in text; wait for explicit decisions and implementation approval.
4. Keep tests, builds, commits, publication, and issue closure deferred until separately authorized. Run npm only in `aura-spend/`; never race `.next`; serialize gates and build batches.
5. One commit per ticket only when authorized. Commits, pushes, merges, and closures are separate approvals.
