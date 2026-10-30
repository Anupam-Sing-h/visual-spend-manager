# AuraSpend handoff after issue #28

## Latest update, owner 2026-10-21

- GitHub #12 now has a verified [implementation-status comment](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/12#issuecomment-6301213283). It remains OPEN pending the required unit/e2e acceptance checks. The recommended next issue is #14, since current budget behavior still conflicts with ADR-001 and blocks dependent #13/#18/#21 design. The prepared prompt is `NEXT_CHAT_ISSUE_14_PROMPT.md`; it authorizes research and a written plan when sent, with implementation and verification still requiring separate approval.
- HEAD on `codex/issue-9` is #12 `e34994c6e621fedfb0529d6f818fbbbfae104e72`, following amended #19 `50a7ab51157a523b767b63a93c2e2ad20edbc875`, which replaces `27eed02`. #19 now defines uncapped using the effective category cap. Its existing GitHub comment was updated and read back, retaining the local-only/unmerged acceptance caveat and closed state.
- #12 contains 21 app files and one roadmap annotation. Amount-only Save creates or reuses an immutable, uncapped Uncategorized system category, with picker/lifecycle guards and collision suffixes without a fixed retry limit. Independent logic review found no blockers. Tests, typecheck, lint, coverage, build, size, e2e, and runtime proof remain unrun by owner direction. Future test suggestions are more than 11 occupied fallback names and concurrent creation.
- Both commits are local only. No push, merge, deployment, or #12 closure was authorized or performed. Session/handoff updates remain uncommitted. `opencode.json` remains unchanged and untracked. Next issue is not selected; #12 verification remains outstanding and #14 owns budget-model implementation.
- This update supersedes the older checkout and #12 research-only instructions below and in `NEXT_CHAT_ISSUE_12_PROMPT.md`. Further implementation and verification need owner direction.

Updated 2026-10-20. This supersedes the next-ticket and #28 status instructions in `HANDOFF_2026-10-19_POST_ISSUE_9.md`. Read root `AGENTS.md` first. Verify the live checkout before acting.

## Current state

- Branch: `codex/issue-9`, HEAD `759965b566d8e9142d042282a6714077a01d90c2`. This #28 commit follows #11 `bdc0fa5`, #9 `b2d35f1`, and docs closeout `4156694`.
- [Issue #28](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/28) is CLOSED per owner request. GitHub readback confirmed `2026-10-20T12:32:59Z`. [Closeout note](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/28#issuecomment-6290921235).
- #28 implements manual-rate atomic vault conversion, exact preview matching, currency audit records, stale-draft guards, CSV currency codes, prepared batch arithmetic, and early-exit empty-vault scans. The ticket commit contains 25 files.
- Evidence is independent source review only. Tests, typecheck, lint, coverage, build, size, e2e, runtime proof, and benchmarks remain unrun for #28. Its unit and e2e acceptance checks remain outstanding. Closure grants no testing approval.
- The commit is local-only. No push, merge, or deployment was authorized or performed. `main` remains off-limits; its last recorded SHA is `6a0ac09`, not a fresh remote check.
- #11 remains open unless separately changed by the owner. Carry forward #9 and #11 build, size, and e2e deferrals. Do not close another issue based on #28's closure authorization.
- Session and handoff doc refreshes are uncommitted. Preserve unchanged, untracked `opencode.json`, all feature branches, and accepted PR #8 `.gitignore` additions. Recheck the index because the auto-stager has acted before.

## Owner-selected next issue

[#12: QuickLog: explicit Save without choosing a category](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/12) is OPEN. Preparing its next-chat prompt authorizes research and planning only.

The requested behavior is a visible Save path that persists an amount without a category selection. Existing amount-plus-chip auto-save must retain its two-tap path. The saved expense must be findable in the ledger and reports. Acceptance includes unit and e2e evidence, to be run only after authorization.

Resolve two decisions before implementation:

1. Choose a dedicated Uncategorized leaf or a precisely defined smart default. Explain stable identity, existing and empty vaults, missing or archived categories, rename/delete behavior, shortcut ranking, and report attribution. A mutable category name must not be the only identity.
2. Read [#19: Budget-model ADR must precede overspend/onboarding work](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/19). Its live acceptance requires the ADR to be merged and #12 rescoped against it. Explain whether #12 can remain a pure logging/taxonomy change and present any proposed sequencing exception for explicit owner approval. Do not infer an exception from this prompt or silently start budget implementation.

## Research entry points

- `aura-spend/src/components/drawers/QuickLogDrawer.tsx`: explicit Save currently appears only for expanded details or a selected category; its handler can fall back to the first ranked chip. Category-chip selection already saves immediately. Reuse the save/date/receipt/Undo pipeline and #28 currency guard.
- `aura-spend/src/utils/validation.ts`: transactions require a real category UUID. A null or sentinel category expands the model and reporting scope.
- `aura-spend/src/services/storage/seedTaxonomy.ts`: seed-once behavior adopts existing vaults without inserting new categories. Adding a seed entry alone does not provide a fallback for existing users.
- `aura-spend/src/utils/leafShortcuts.ts`, category lifecycle code, and `DexieRepository.ts`: investigate live-leaf eligibility, deleted or archived categories, referenced-category deletion guards, and concurrent saves.
- `aura-spend/src/components/ledger/LedgerView.tsx` and `aura-spend/src/utils/reportAggregates.ts`: verify real attribution. A display label saying Uncategorized does not prove a missing category participates correctly in reports.
- Read existing QuickLog, transaction-details, taxonomy/storage, and report tests without executing them. Inspect applicable e2e helpers and specs for later authorized acceptance coverage.

## How to work forward

1. Verify branch, HEAD, worktrees, staged and unstaged paths, and untracked files. Read current #12 and #19 from GitHub. Read PRD, TECH_STACK, DEVOPS, and relevant roadmap entries in that precedence order. Keep `archive/` unopened.
2. Delegate scoped read-only existing-versus-proposed research. Return an acceptance map, affected files, conflicts with #28 and category/report rules, the category recommendation, and the #19 decision boundary.
3. Present a written plan in chat with scope, non-goals, UX, storage changes, alternatives, branch/base, risks, tests to add, and deferred evidence. Ask approval questions in text. Wait for explicit decisions and implementation approval.
4. Propose an issue branch such as `feat/issue-12-amount-only-save` from `codex/issue-9@759965b` to retain the local #9/#11/#28 work. Do not create or switch branches yet. Explain the stacked dependency and preserve the uncommitted docs; a fresh branch from main lacks these changes.
5. After approval, the main agent implements the smallest optimized change. Preserve offline static export, integer money through `money.ts`, repository-only persistence, frozen legacy themes, and chip auto-save. Independent review precedes closeout.
6. Keep all tests and gates deferred until the owner authorizes them. Then delegate gates to subagents, prefer GPT 6 Luna where available, serialize execution, and run npm only in `aura-spend/`. Dexie suites run serially; use `npm test -- --fileParallelism=false` for an authorized full suite. Builds need their own approval and one serialized clean build, manifest check of at least 14 entries, size, and e2e batch. Never race `.next`.
7. Retain original roadmap ticket text and append one concise status sentence. Update session/handoff facts, decisions, actual evidence, and deferrals. One commit per ticket only when authorized. Commit, amend, push, merge, deployment, and issue closure are separate approvals. After an authorized commit, record its actual SHA and next issue without silently amending it.

PowerShell 5.1 does not support `&&`, `head`, or `tail`; use separate commands or guarded steps and quote `"@visual"`. Follow sandbox approval prompts for blocked required commands, without changing sandbox settings.

The ready-to-share prompt is in [NEXT_CHAT_ISSUE_12_PROMPT.md](NEXT_CHAT_ISSUE_12_PROMPT.md).
