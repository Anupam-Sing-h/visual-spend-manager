# Independent review

Head: 40839e70e6a28cc48e97b783c1c9ca8371495d9a
Reviewer: independent read-only review subagent, two rounds
Verdict: PASS after fixes, no outstanding blocking findings

## Round 1, full diff

Standards: PASS. Spec: PASS. Verdict: approve with fixes.

Required changes:

1. No test proved that the seed's settings merge keeps an existing row's
   `theme`, `accentColor` and `currencyCode`; dropping `...current` would reset
   a user's preferences and every test would still pass. A test was added.
2. `e2e/helpers.ts` claimed that opening the database without a version
   prevents creating it. Opening a missing name does create a version-1
   database; the `indexedDB.databases()` probe is what prevents it. The comment
   was corrected; the code was already right.

Accepted should-fix: the marker write duplicated `updateSettings`'s row merge,
so a later invariant added there would silently not apply to seeding. One
`mergeSettingsRow` is now shared by both.

## Round 2, the fixes

- Refactor equivalence: PASS, checked against `main`'s `updateSettings` for
  validation order, revision semantics (row with one, row without, patch
  supplying one), the currency-code path, table scope and `assertDraftCurrency`
  placement.
- New test: proves it. Every pre-written value differs from its default, so
  dropping `...current` fails all three assertions.
- Helper comment: accurate.
- Tree spec: correct, no assertion weakened.
- Scope: PASS, seven files, all belonging to issue #56, and no theme,
  `MINIMIZED_H`, money, workflow, `next.config.ts`, model, validation or
  Dexie-version change.
- Verdict: approve with fixes, requiring `...(current ?? DEFAULT_APP_SETTINGS)`
  so the merge stays bit-identical for existing rows. Applied verbatim.

## Confound

The reviewers are agent subagents reading the diff, not a human. Round 2
covered the delta plus a re-check of the refactor against `main`, not a second
full read of the whole change.
