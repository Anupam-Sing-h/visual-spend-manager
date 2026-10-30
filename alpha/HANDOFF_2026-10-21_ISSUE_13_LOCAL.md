# Issue 13 local implementation

Updated 2026-10-21. Branch `feat/issue-13-onboarding` starts from `codex/issue-9` at `16b268bb92e1c9ae06ea96ac1008f25db2fa9442`, retaining issues 19, 12 and 14. The owner authorized the ticket commit, local integration into `codex/issue-9` and GitHub issue closure. No push, main merge or deployment is authorized. Resolve the ticket SHA with `git log` after integration; the final local closeout below records the actual result.

## Result

The calendar opens directly with a dismissible first-expense invitation. Budget, category and theme setup are optional. The first money form confirms currency separately, then opens its normal editor. The existing currency picker works within the drawer, and Escape closes the picker first. Existing financial history suppresses setup without changing stored amounts.

Saving the first expense retires the invitation atomically. Failed saves preserve it; Undo does not restart it. A pending save cannot close a different drawer opened later. Unbudgeted calendar cells stay neutral. Set budget opens the viewed month's editor.

The owner confirmed all four manual checks: first INR expense without a budget, reload and subsequent expense without repeated prompts, viewed-month budget entry, and Undo followed by reload without restarted onboarding.

The owner also confirmed all five additional manual checks: welcome dismissal survives reload, cancelling an unsaved first expense preserves the invitation, first-entry USD selection persists after reload, Escape closes only the embedded currency picker, and budget entry before any expense confirms currency and saves through the budget editor. All nine requested manual checks passed.

## Verification

- Independent source review found no remaining blockers after fixes for nested-picker Escape, currency acknowledgement races, pending-save drawer isolation and the live-settings pointer race.
- Final typecheck passed. Lint passed with the existing unused `CurrencyRate` import warning in `money.test.ts`.
- Currency gate tests passed 21/21, including a deterministic pointerdown/live-update/pointerup regression proven red before the fix and green afterward. Onboarding passed 12/12, QuickLog 17/17 and category editor 12/12. AppDrawers passed 3/3 on a solo rerun after the known dynamic-import timeout.
- The full serial unit run finished with 1208/1245 tests passing in 116/125 files. Its 37 failures were stale currency, budget-label and async-render fixtures. Those nine affected files subsequently passed all 131 tests in scoped solo rechecks. There is no clean full-suite run after these fixture corrections.
- Seven onboarding browser cases were attempted against the existing preview. Every navigation failed with `net::ERR_CONNECTION_REFUSED` at `http://localhost:3000/`, before app assertions. Automated browser proof is INCONCLUSIVE. No server was started or stopped for that attempt.
- Build, size, coverage and full static-export e2e remain unrun for this issue. A fresh build-gated batch still needs owner authorization under the standing project rule.

Ignored local evidence is in `aura-spend/qa-evidence/issue-13/`, including `full-unit.log`, `scoped-unit-final.log`, `categories-unit-final.log`, `typecheck-final.log`, `lint-final.log` and `browser-dev-final.log`. Navigation-error screenshots are not visual acceptance evidence.

## Resume

Restore or identify a running preview, then rerun the seven cases with `npx.cmd playwright test --config=qa-evidence/issue-13/playwright.dev.config.ts` from `aura-spend/`. The ignored config currently targets port 3000. Do not race a build against a dev server or typecheck. Preserve existing unrelated documentation edits and unchanged untracked `opencode.json`.

Formal committed-head proof remains pending; the current evidence describes the tested implementation before commit. Recommended next issue is #18, a one-time month-budget suggestion from actual spending, because #13 and #14 have now settled its onboarding and budget-model dependencies. Research and a written plan should decide eligibility, sample quality, projection, rounding, currency handling and accept/edit/skip behavior before implementation. See `NEXT_CHAT_ISSUE_18_PROMPT.md`.

## Authorized closeout

Commit `843496a3363890f82970f10281fdcc71923bb9fc` was created on `feat/issue-13-onboarding` and fast-forwarded into local `codex/issue-9`. Both branches point to that SHA, the feature branch is preserved, and the index is empty. GitHub #13 was closed at `2026-10-21T12:36:49Z`; state and the [closeout comment](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/13#issuecomment-6316061417) were read back. No push, main merge or deployment occurred. Verification limits above remain in force. Pre-existing documentation edits and untracked `opencode.json` were preserved; this closeout refresh remains uncommitted. Next recommended issue is #18.
