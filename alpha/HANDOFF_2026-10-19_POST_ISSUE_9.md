# AuraSpend — handoff after issues #9 and #11

Superseded on 2026-10-20 by [the #28 closeout and #12 handoff](HANDOFF_2026-10-20_POST_ISSUE_28.md). Older status and next-ticket instructions below are historical. #28 is closed with unrun acceptance checks; #12 is the owner-selected research topic, subject to its category decision and the #19 sequencing gate.

Updated 2026-10-20. Start here and read root `AGENTS.md`; this supersedes prior session-entry prompts. Recheck live state before acting.

## Current closeout after #28

Owner authorized one local commit on 2026-10-20. Commit `759965b566d8e9142d042282a6714077a01d90c2` on `codex/issue-9` contains the 25 reviewed #28 files. The commit includes atomic vault conversion, exact preview matching, stale-draft guards, batch optimizations, regression cases, and product docs. Independent source review found no blockers. Tests, typecheck, lint, build, size, e2e, runtime proof, and benchmarks remain unrun for #28. No push, merge, deployment, or issue closure was authorized or performed.

This entry supersedes older uncommitted-status notes below. The pre-existing `AGENTS.md` and handoff refreshes remain outside the ticket commit and now record its actual SHA. `opencode.json` remains unchanged and untracked. Next is owner-authorized #28 verification, then the owner-approved #19 budget ADR before #12/#13/#14/#18. A new session requires fresh research and plan approval for new implementation.

## Branch and publication state

- Working branch: `codex/issue-9`. Local #11 ticket commit `bdc0fa5`; this docs refresh is uncommitted on top. The commit contains the prior handoff; obtain the exact HEAD with `git log -1 --format=fuller` rather than guessing.
- Parent: docs closeout `4156694`, created on `codex/docs-p2-closeout` and fast-forwarded into the issue branch with owner approval.
- Main last verified at `6a0ac09f2129b0721181cf27d0d5c87550971b2a`; no work on main until explicitly authorized. No push or merge of #9/#11 authorized. Local implementation is not on main or deployed.
- Expected after commit: clean index and tracked worktree; only unchanged, untracked `opencode.json`. Auto-stager has previously staged it: inspect index, stage explicit paths, never include it. Accepted `.gitignore` additions and every feature branch remain preserved.
- A fresh branch from main lacks these docs and #9/#11. Before the next implementation, propose a branch/base explicitly: a stacked branch from `codex/issue-9` retains both, whereas an independent main-based branch needs a deliberate docs/dependency strategy. No next branch is authorized merely by this recommendation.

## Issue #9 outcome and evidence

[Issue #9](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/9) is CLOSED per owner request, verified via GitHub on 2026-10-19. Closure is not publication or proof of deferred gates. [Closure evidence comment](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/9#issuecomment-6268414690).

Month `DayDetailDrawer` and Week `DayTimeline` retain header day-copy and row editing. Row trash reveals Confirm delete / Keep it, one confirmation per list. Confirm uses the existing soft-delete/five-second Undo pipeline; cancelling preparation or navigating prevents late deletion. Named 44px trash controls are keyboard accessible. Month has an inline Undo inside the modal; the global toast alone is unreachable behind Vaul's focus/pointer boundary. Escape cancels a confirmation before dismissing the drawer, through optional `SheetShell.onEscapeKeyDown`; other drawers retain defaults.

- Scoped review: PASS after modal Undo, native-capture Escape and pending-cancel focus fixes.
- Full serial unit suite: **121 files / 1117 tests PASS**.
- Following the final focus-only edit: **typecheck PASS, lint PASS, shared delete-action suite 7/7 PASS**. Do not describe the full suite as rerun after that final edit.
- Verification subagent explicitly used available **GPT-6-luna**. Initial sandbox EPERM blocked test collection; elevated rerun succeeded. Earlier real failures (test query typing and Escape dismissal) were fixed before green evidence.
- E2E specs `day-copy.spec.ts` and `timeline-copy.spec.ts` now cover header copy and confirmed delete/Undo, but were **not executed**. Build, size, e2e and fresh coverage are not proven for #9; no local build is authorized. Prior P2 CI only proves P2.
- Existing shared helper limitations remain: persistence writes are unawaited, and income toast copy still says “Expense deleted.” No persistence/schema, currency or recurring-series semantics were changed.

## Issue #11 outcome and evidence

Issue [#11](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/11) remains OPEN; closure needs separate owner authorization. Local ticket commit `bdc0fa5` on `codex/issue-9` implements the approved redesign: 48px amount hero with keypad on demand, full-width editable category (inline quick chips + CategoryBrowser), date below, optional details disclosure, and sticky 48pt Save/delete; QuickLog defaults are unchanged. Scoped evidence: typecheck + scoped ESLint PASS, `TransactionEditSheet` 14/14, `SmartLeafChips` 3/3, `NumpadKeypad` 10/10; manual preview confirmed a Groceries → Restaurants change saved and repainted the ledger. The prior full suite is stale for this redesign; the updated e2e spec was not executed; build/size/e2e remain deferred. No push/merge authorized.

## Issue #28 implementation (owner-approved model a; uncommitted)

Owner authorized the performance cleanup on 2026-10-20. The conversion plan now computes each target amount once and reuses it for preview totals and writes. Rate arithmetic is prepared once per batch, and stale snapshots are rejected before conversion math. Empty-vault checks stop at the first nonzero amount without retaining row arrays. Summary counts use count operations. Atomic transactions and currency guards remain in place. Independent source review found no blockers. Regression cases are updated but unexecuted, and no benchmarks or gates ran. These edits remain local and uncommitted.

Owner authorized the review fixes on 2026-10-20 and requested an optimized implementation. The fixes remain local and uncommitted. Conversion now checks the exact reviewed amount-row snapshot inside its transaction, and empty-vault switching checks and writes atomically. Currency revisions reject stale money drafts, queued saves, and old-denomination Undo snapshots. Restores assign a fresh revision. The picker now scrolls within the viewport, protects preview amounts with Privacy Shield, validates rate text against its integer pair, and offers preview refresh after a rejected confirmation. The settings test syntax is repaired. Regression cases and affected fixtures are updated but unexecuted. Independent source review was used. No tests, typecheck, lint, build, size, or e2e commands were run. The testing and commit restrictions remain in force.

Owner approved model (a) on 2026-10-20 after the four-model decision memo and instructed: implement, but do not run regression testing and do not commit until explicitly authorized. Current state on `codex/issue-9`:

- Production code and docs edited but NOT committed; no typecheck, lint, unit, build, size or e2e command has been run for this work.
- Model: an explicit owner-entered rate re-denominates the whole vault once; zero-amount vaults switch directly; no live FX and no silent relabeling.
- Added `CurrencyCode` + `CurrencyConversionRecord` (`types/models.ts`), `parseCurrencyRate`/`convertCents` BigInt half-up helpers (`utils/money.ts`), `CurrencyConversionRecordSchema` + optional `AppSettings.lastCurrencyConversion` (`utils/validation.ts`), repository `getCurrencyAmountSummary`/`previewCurrencyConversion`/`convertVaultCurrency` with one atomic Dexie transaction over live + tombstoned transactions, category caps, budgets and bills plus the settings audit (`IExpenseRepository.ts`, `DexieRepository.ts`).
- UI: `CurrencySelectSheet` is now select → rate + exact before/after preview → confirm, with a zero-rounding warning and surfaced errors; the old silent `catch {}` is gone.
- CSV exports gained a `Currency` column; PRD FR-SET-03 amended in place; TECH_STACK §8.1/I01/§14.1 plus a 2026-10-20 changelog entry updated.
- Tests written but UNEXECUTED: money rate table/branches, `DexieCurrencyConversion.test.ts`, CSV currency column; `SettingsMain.test.tsx` now covers the zero-amount direct switch.
- Deferred: full regression/coverage, typecheck/lint, build, size and e2e — awaiting explicit owner authorization. No push/merge/issue closure authorized. #19 budget ADR remains next after #28; #9/#11 deferrals still stand.

## Next issue and approval boundary

Recommended next: [#28 — currency-switching conversion model](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/28). It is owner-approved as model (a) and implemented uncommitted per the section above; it now awaits owner-authorized regression and commit. The decision memo covered current behavior (a vault-wide `currencyCode` that only swapped display symbols while amounts stayed untagged integer minor units), options (a) manual one-shot rate, (b) per-transaction currency, (c) display-only conversion with a stored rate, and (d) lock after first log, plus migration/rollback, before/after confirmation UX, a money-invariant/test plan and risks.

After #28, [#19 — budget-model ADR](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/19) must land before #12/#13/#14/#18. #10 is already closed; #5's reports/size gate remains tracked. Do not silently switch to #12 or budget implementation without owner direction.

## Working forward

1. Read instructions and this handoff; verify branch, HEAD, main, worktrees, index and untracked files. Preserve unexpected user work. No branch switch, fetch, history rewrite or cleanup merely to match a handoff.
2. Main agent implements; subagents handle scoped research, reviews and gates. Prefer explicitly selected GPT-6-luna for checks when available; report any model limitation honestly.
3. Research → written plan (including branch base, dependencies, tests and deferrals) → explicit owner approval → implement. Ask in text unless owner invites the question tool.
4. All npm commands in `aura-spend/`. PowerShell 5.1: no `&&`, `head` or `tail`; use separate calls or guarded steps; quote `"@visual"`. Do not load `archive/`.
5. Serialize typecheck → lint → unit checks. Full serial command: `npm test -- --fileParallelism=false`; Dexie timeout gets one solo retry. Let failures print their assertion/stack; main agent fixes and subagent re-verifies.
6. No local build until explicitly authorized. If later allowed, one serialized clean build → manifest entries ≥14 → size → e2e batch; never race `.next`. Keep #9/#11 e2e and build/size verification on the deferred list.
7. Money stays integer minor units, persistence through repository, static export/offline constraints and frozen legacy themes stay intact.
8. Docs ride in the ticket commit: retain original roadmap ticket text and append one concise status/evidence sentence. One commit per ticket; amend/push/merge/issue closure each require explicit authorization. After the commit, update `AGENTS.md` session state and this handoff with the actual SHA and next issue.

## Copy-ready next-session prompt

```text
Read root AGENTS.md and alpha/HANDOFF_2026-10-19_POST_ISSUE_9.md.
Verify the live branch, HEAD, worktrees, worktree changes and index first.
Expected base: codex/issue-9 with local #11 commit bdc0fa5 and possibly
a post-commit docs refresh on top; resolve HEAD with git log. main remains
6a0ac09. Verify rather than assume.

Issue #28 model (a) is owner-approved and implemented uncommitted on top of
bdc0fa5: inspect the diff on types/models, utils/money, utils/validation,
IExpenseRepository/DexieRepository, CurrencySelectSheet, CSV export, tests and
the PRD/TECH amendments. No test, typecheck, lint, build, size or e2e command
has run yet. Do NOT run regression testing and do NOT commit until the owner
explicitly authorizes; when authorized, run serial units first, then
typecheck/lint, then the batched build+manifest+size+e2e evidence. Confirm
that the zero-amount direct switch, atomic rewrite (tombstones/caps/budgets/
bills), half-up BigInt rate math, audit stamp and surfaced errors hold. Never
rewrite money silently.

If I prefer a different ticket (for example #12), stop and ask; do not
silently switch scope. After approval: propose the branch/base (preserve
this handoff and bdc0fa5), implement one ticket, update roadmap/AGENTS/handoff
with actual evidence, and send scoped gates to subagents. Run npm only in
aura-spend/; observe PowerShell 5.1 limits; no build/size/e2e until authorized.
Preserve unchanged untracked opencode.json, accepted .gitignore additions and
all feature branches. No commit, amend, push, merge or issue closure without
new explicit approval.
```
