# Handoff writing rulebook

Use this guide when work pauses, moves to another chat, or reaches an authorized commit or closeout. A handoff must let the next agent resume without guessing the scope, permissions or evidence.

## Capture the current state

1. Read [AGENTS.md](../AGENTS.md), the relevant previous handoff and the owner's current instructions. Preserve decisions that still apply.
2. Check the branch, HEAD, worktree, working changes and staged files. Use read-only Git commands such as `git status --short`, `git branch --show-current`, `git log -1` and `git diff --cached --name-only`.
3. Separate observed facts, owner-reported results, recommendations and unknowns. Recheck inexpensive local evidence. Do not run tests or publication actions merely to fill the handoff.
4. Write the required sections below. Keep the handoff focused on the current task and link older records for background.

## Name and maintain the file

- Store handoffs in `alpha/HANDOFF_YYYY-MM-DD_TOPIC.md`. Use a short issue or task name, such as `HANDOFF_2026-10-26_DOCS_GUIDANCE.md`.
- Use the user's date in Asia/Calcutta. When time matters, include the `+05:30` offset.
- Update the same task's active handoff while work continues. For a new day or task, create a new file and link its predecessor. State which earlier record it supersedes and for which scope.
- Keep earlier evidence identifiable when correcting a claim. State what changed and why. Preserve unrelated handoffs and the frozen session-history snapshot.
- After an authorized commit, record the actual SHA and integration state. Uncommitted handoffs must say they are uncommitted.
- A handoff included in a commit cannot contain that commit's final SHA. Record the source state, then refresh the SHA after reading back the commit. Do not amend without authorization.
- Add the handoff to the [AGENTS document index](../AGENTS.md#document-index). Update its startup pointer when the new file becomes the primary resumption record.

## Use this template

Replace the bracketed fields with facts. Write `none`, `unknown` or `not applicable` when appropriate. Remove no required section.

```markdown
# [Issue or task] handoff

Updated: [YYYY-MM-DD, optional time with +05:30]
Status: [research only / in progress / local implementation / acceptance pending / accepted]
Previous handoff: [relative link or none]
Supersedes: [record and scope, or none]

## Scope and authorization

Objective: [the owner's requested outcome]
Approved: [actions and scope already authorized, with decision date or message reference]
Requires approval: [remaining actions that need owner authorization]
Decisions and dependencies: [accepted choices, linked ADRs and unresolved prerequisites]

## Git and working state

- Workspace and branch: [path and branch]
- HEAD: [actual SHA]
- Base and dependencies: [starting revision and required prior work]
- Changes: [committed files, uncommitted files and unrelated work to preserve]
- Index: [staged files or none, including preexisting staged work]
- Publication: [local commits, pushed revision, PR, main integration, deployment and issue closure, each stated separately]

## Changes and review

[Briefly describe the resulting behavior or documents and link the affected files.]
Independent review: [reviewed diff or revision, verdict, unresolved findings and any later edits not reviewed]

## Verification evidence

| Check and observer | Command or manual flow, with cwd | Revision and working changes | Result and observed counts or behavior | Evidence |
| --- | --- | --- | --- | --- |
| [check; agent-observed or owner-reported] | [exact command or steps] | [tested SHA and relevant uncommitted changes] | [status; counts, failure or behavior] | [artifact path, run URL or no retained artifact] |

Deferred or unrun checks: [scope and reason]
Retries: [original failure and scoped retry outcome, or none]
Runtime acceptance: [what was exercised and observed, or why it remains outstanding]

## Blockers and next step

Unresolved: [failures, decisions, infrastructure limits or none]
Recommended next step: [one concrete action, target files and acceptance condition]
Authorization for that step: [already approved scope, or approval still required]
Read next: [links to the relevant specification, ADR, roadmap ticket and evidence]
```

## Report evidence precisely

Use `PASS`, `FAIL`, `UNRUN`, `DEFERRED` or `INCONCLUSIVE` for each check. Include the tested revision and any relevant uncommitted changes.

- `PASS` means the stated check completed and the result was read back. Name its exact scope.
- `FAIL` means the check completed with a failing result. Preserve the assertion or error and affected test.
- `UNRUN` means the check was not executed.
- `DEFERRED` means execution was deliberately postponed. Record the reason and any approval still needed.
- `INCONCLUSIVE` means the attempt did not establish acceptance, such as a browser server that never became ready.

Keep earlier or inherited evidence tied to its original revision. A solo retry does not replace a full-suite result. Source review, build success, browser acceptance and owner-reported results remain distinct. Record artifact paths accurately and say when an artifact is absent, local-only or not retained.

## Check the handoff before finishing

1. Confirm every required section is present and every relative link resolves from the handoff's location.
2. Confirm Git state and recorded SHAs agree. Preserve unrelated files, staging and branch state.
3. Confirm failed, deferred and inconclusive checks remain visible. Do not describe acceptance as complete while required proof is outstanding.
4. Confirm the next step preserves the [approval boundaries](../AGENTS.md#approval-and-git-boundaries). A recommendation grants no permission.
5. Obtain independent review of the document diff and read back the final file. Apply `unslop` to the prose. Name credentials only; include no credential values or sensitive raw logs.

## Write a continuation prompt

When requested, create `alpha/NEXT_CHAT_ISSUE_N_PROMPT.md`, or use a short task name for work without an issue. Link the primary handoff and the minimum supporting documents. State the objective, base, preserved work, open decisions, acceptance condition and authorization limits.

The default continuation scope is research and a written plan. Record any additional explicit owner authorization accurately. Follow [verification guidance](AGENT_VERIFICATION.md) for checks; listing a command in a prompt does not authorize running it.
