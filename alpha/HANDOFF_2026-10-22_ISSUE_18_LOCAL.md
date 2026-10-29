# Issue 18 local closeout

Updated 2026-10-22.

## Result

Commit `41781719f4246152fe11623f2a99983443ea23dd` contains the 18 reviewed issue #18 files. The owner authorized this ticket commit and integration into local `codex/issue-9`. Integration fast-forwarded from `843496a3363890f82970f10281fdcc71923bb9fc`; the preserved feature branch `feat/issue-18-budget-suggestion` points to the same new commit. Main was untouched. No push, deployment or issue #18 closure occurred.

The calendar offers one optional month-budget suggestion after 14 complete days of observation, with accept, inline edit and skip. Integer money math, atomic claiming and conditional saving, manual-budget suppression, currency guards and restore suppression follow ADR-001. The ticket also repairs Month-view preference restoration while preserving selected-date authority in Week view.

## Evidence and limitations

Independent final source review found no blockers. It confirmed the pre-observation suppression fix, success confirmation, Edit browser readback and month-restoration tests. A suspected pending-claim navigation issue was withdrawn after tracing the keyed calendar subtree, which unmounts the old presenter on month changes.

The owner reports all tests, build and e2e pass after a clean rebuild, except size:

| Route | gzip kB | Limit | Result |
| --- | ---: | ---: | --- |
| Calendar | 173.13 | 215 | PASS |
| Reports | 51.83 | 40 | FAIL |
| Ledger | 57.55 | 55 | FAIL |
| Print | 5.10 | 20 | PASS |

Read-only artifact checks found 14 entries in `.next/app-build-manifest.json` and `test-results/.last-run.json` with `status: passed` and no failed tests. These do not supply full run counts, establish source identity for every prior run, or prove the committed head at runtime. No tests, quality gates, build, size or e2e commands were rerun during closeout. Release readiness remains incomplete while size is red.

Issue #5 was updated with the owner-reported results and verified by readback: [size-gate update](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/5#issuecomment-6325652864). The comment distinguishes local results from historical merged-main CI and does not assert a new root cause.

## Next

Recommend issue #5 before another product feature: investigate both Reports and Ledger chunk attribution, compare a trusted baseline, and present a written repair plan. Budget changes and implementation require owner approval. No new issue branch or implementation is authorized by this recommendation.

The index was empty after integration. Unrelated AGENTS/handoff edits, the older #14 roadmap update and untracked `opencode.json` were preserved. Only that roadmap edit was temporarily stashed for the branch switch, then restored successfully. The session-state refresh and this handoff remain uncommitted; no amend was performed.
