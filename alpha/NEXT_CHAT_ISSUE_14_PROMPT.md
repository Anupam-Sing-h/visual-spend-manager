# New-chat prompt for issue #14

Historical prompt: issue #14 has since been implemented. Use the current handoff and verify live Git state before starting new work; this prompt does not grant current authorization.

```text
Work on AuraSpend issue #14, "Re-think month-budget creation and management together with category budgets."

Start with read-only research and a written plan. Do not implement until I approve the plan. Do not run tests, typecheck, lint, coverage, build, size, e2e, or runtime benchmarks until separately authorized. Do not commit, amend, push, merge, close issues, or deploy without separate approval.

Workspace: C:\Assigment\Calendar-Centric Personal Expense Management App
Read AGENTS.md and alpha/HANDOFF_2026-10-20_POST_ISSUE_28.md, including their latest 2026-10-21 updates. Verify the branch, worktree, HEAD, index, and untracked files before trusting the handoff. Keep main off-limits and preserve all existing branches, uncommitted session files, and unchanged untracked opencode.json. All npm commands belong in aura-spend/, never the repo root. Do not load archive/.

Expected checkout is codex/issue-9 at local #12 commit e34994c6e621fedfb0529d6f818fbbbfae104e72, following amended #19 ADR commit 50a7ab51157a523b767b63a93c2e2ad20edbc875 and #28 currency commit 759965b566d8e9142d042282a6714077a01d90c2. Recheck these facts. #19 is closed by earlier owner direction but its ADR remains local-only and unmerged; closure does not satisfy the original merge acceptance. #12 remains open with an implementation-status comment recording that its acceptance tests are unrun. No push or merge has been performed.

Read live GitHub #14, #19, #12, #13, #18, and #21 in Anupam-Sing-h/visual-spend-manager. Read alpha/adr/ADR-001-budget-model.md and the relevant PRD and TECH_STACK sections. The accepted model is settled: an independent per-month primary ceiling, optional recurring soft category targets, parent-envelope rollup, uncapped determined by the effective rolled-up cap, strict greater-than for actual over, equality labeled at limit, projected over explicitly labeled, and over-allocation warnings that never block logging. Uncategorized stays uncapped. Category caps are not month-specific. Preserve existing amounts, integer money math, repository persistence, #28 currency guards, and the two-tap QuickLog path.

Delegate a scoped read-only comparison of the current code against ADR-001. Known leads to verify: categoryTree.ts still adds parent and child caps, report projection copy says Over budget, equality boundaries differ, and OverspendSheet lacks the ADR's over-allocation explanation. Check category attention at every node, including child-over/parent-under, zero and missing caps, month-budget management entry points, allocation behavior, and existing-vault migration.

Likely entry points are src/utils/categoryTree.ts, projection.ts, budgetProgress.ts, categories/categoryList.ts, components/categories/CategoryManagerView.tsx, AllocationPanel.tsx, drawers/CategoryEditDrawer.tsx, OverspendSheet.tsx, and reports/OverviewSection.tsx. Resolve actual paths rather than assuming every filename is in the same directory.

Return a concise gap/acceptance map, affected files, proposed implementation slices, UX options and recommendation, migration/notice approach, and an eventual verification plan. Propose how to present child attention and non-additive overage diagnostics. Surface remaining owner decisions about management layout and a one-time migration notice. Keep #13/#18/#21 implementation out of scope.

Propose a branch/base retaining the local #9/#11/#28/#19/#12 stack; do not silently start from main or create a branch yet. An appropriate proposed branch is feat/issue-14-budget-model from the verified current HEAD. Record the unmerged ADR dependency and seek an explicit sequencing decision where needed.

Use read-only subagents for comparisons and later independent review. Future authorized gates must run in subagents, serialized with builds, with Dexie suites solo or fileParallelism=false. Prefer GPT 6 Luna for test/build jobs when supported and disclose actual model limitations. PowerShell 5.1 has no &&, head, or tail. Respect the existing separate approvals for implementation, testing, builds, commits, publication, and closure.

End with a written plan and concise decision questions in text. Wait for my approval before changing implementation.
```
