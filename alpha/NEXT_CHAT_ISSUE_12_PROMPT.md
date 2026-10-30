# Next-chat prompt for issue #12

Historical prompt: issue #12 has since been implemented. Use the current handoff and verify live Git state before starting new work; this prompt does not grant current authorization.

```text
Work on AuraSpend issue #12, "QuickLog: explicit Save without choosing a category."
Start with read-only research and a written plan. This prompt does not authorize
implementation or testing.

Workspace: C:/Assigment/Calendar-Centric Personal Expense Management App.
Read AGENTS.md and alpha/HANDOFF_2026-10-20_POST_ISSUE_28.md first.
Verify branch, HEAD, worktrees, index, unstaged changes, and untracked files.
Expected branch is codex/issue-9 at 759965b566d8e9142d042282a6714077a01d90c2.
That local #28 commit follows #11 bdc0fa5 and includes #9 and docs 4156694.
Preserve local doc refreshes, all branches, accepted .gitignore additions,
and unchanged untracked opencode.json. Main is off-limits.

#28 was closed at my request, with a GitHub closeout note. Its code is local-only;
no push, merge, or deployment occurred. Its tests, gates, benchmarks, and runtime
proof remain unrun. Closure does not waive those checks or authorize testing.

Read current GitHub issues #12 and #19 in Anupam-Sing-h/visual-spend-manager.
#12 needs a visible amount-only Save path while preserving the existing two-tap
category-chip auto-save. Saved expenses must be findable in ledger and reports.

Before code, compare a dedicated Uncategorized leaf with a defined smart default.
Recommend one and explain stable identity, existing/empty vaults, missing or
archived categories, rename/delete behavior, shortcut ranking, concurrency,
and report attribution. A transaction currently requires a real category UUID.
Check the existing explicit Save fallback and seed-once behavior before proposing
new storage. Preserve the shared save/date/receipt/Undo pipeline and #28 guards.

#19 explicitly gates #12 behind a budget-model ADR. Surface that prerequisite.
Explain whether a narrow logging/taxonomy-only scope can avoid budget changes,
and ask me to approve either the prerequisite path or an explicit narrow exception.
Do not assume this prompt waives #19 or switch to budget implementation silently.

Use a read-only subagent for scoped existing-versus-proposed research. Return an
acceptance map, relevant files, conflicts, a category recommendation, and a written
plan covering UX, storage, performance, edge cases, tests, and deferred checks.
Propose a dedicated issue branch from codex/issue-9@759965b, explaining its stacked
dependencies and preservation of local docs. Do not create/switch branches yet.
Ask decision and approval questions in text; wait for my approval before coding.

Working rules:
- PRD > TECH_STACK > DEVOPS > sprint files > design. Never read archive/.
- Keep the implementation small, offline, and optimized. Money stays integer
  minor units through money.ts; persistence uses the repository contract.
- Main agent implements; subagents handle research, independent review, and
  authorized gates. Prefer GPT 6 Luna for gates when available; disclose limits.
- No tests, typecheck, lint, coverage, build, size, e2e, benchmarks, or runtime
  verification until I explicitly authorize them. Existing #9/#11 deferrals remain.
- Once authorized, serialize gates and Dexie files. Run all npm commands from
  aura-spend/. Full-suite command: npm test -- --fileParallelism=false.
  A separately authorized build batch must check manifest entries >=14, then
  size and e2e against that fresh export. Never race .next or rebuild repeatedly.
- PowerShell 5.1: no &&, head, or tail. Quote "@visual". Required blocked commands
  use the sandbox approval prompt; do not change sandbox or tool settings.
- Keep original roadmap ticket text and append a concise status sentence.
  Update session and handoff docs with decisions, actual evidence, and deferrals.
- Do not commit, amend, push, merge, deploy, close issues, or delete branches
  without separate explicit authorization. Stage by filename and inspect the index.

Your first deliverable is the research findings, category recommendation,
#19 dependency decision, proposed branch/base, and implementation plan.
No prior chat's implementation approval carries forward to #12.
```
