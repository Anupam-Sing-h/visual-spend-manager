# Issue #5 local repair

Updated 2026-10-22.

The owner committed the initial measurement repair as `a1e5d9b`, added the storage/chrome optimizations, and authorized updates and amendment. The reviewed repair is commit `2bf70ef649b4eaaea615cb2d6e6eddc53097353e`; on 2026-10-23 it was fast-forwarded from `fix/issue-5-size-attribution` into local `codex/issue-9`, based on `codex/issue-9@249cc79`. The issue branch remains preserved. Unrelated dirty documentation and untracked `opencode.json` remain preserved. No push, main integration, deployment, or issue closure occurred.

The checker measures ancestor-plus-page scripts, validates exported script membership and byte identity, and preserves the 215/40/55/20 KB limits. Shell haptics/privacy settings now use a post-mount snapshot with a lazy subscription in the existing `live.ts` seam. Update notifications load Sonner asynchronously. Ledger content uses its existing client-only loading boundary with a lazy module. CPU timing is disabled because these four gates constrain gzip bytes; browser execution remains covered by Playwright.

Independent source review found no runtime blockers after the reactive-seam correction. Typecheck and lint passed, with one existing unused `CurrencyRate` warning. Size-graph tests passed 15/15. Scoped app tests passed 44/44: StorageProvider 7, privacy 5, SettingsMain 6, keypad 10, haptics 12, and update flow 4. The fresh analyzed build on `2bf70ef` passed with 14 manifest entries, and exported script membership and byte identity passed. Gzip kB: Calendar 190.65/215, Reports 5.80/40, Ledger 1.49/55, Print 5.25/20, all PASS. Evidence is in `aura-spend/qa-evidence/issue-5-final/`.

Browser acceptance remains INCONCLUSIVE. Two attempts at `npm.cmd run e2e -- size-attribution offline-resilience` each started 0/5 tests because Playwright's static server did not become ready on port 3005 (the `npx serve` output only reported an update-check warning). The fresh `out/` is ready: run `npm run serve` from `aura-spend/`, check Reports tabs/month switching, Ledger filtering/edit/save, reload, and offline persistence. No additional build is needed.

The earlier full serial run, before these product changes, passed 1367/1369 tests across 130 completed files. The omitted worker-timeout file passed 12/12 alone. Two issue #21 assertions remain unresolved and were not rerun in the final scope: `overspendProjection.test.ts:163` and `TransactionEditSheet.test.tsx:520`. Full-suite coverage and full e2e are deferred under the owner's token/time constraint; final browser scope is the three route graph/content/reload checks and two offline checks.

Next recommendation: resolve #21 acceptance by investigating the two known failing assertions before selecting a new feature. The app source and index are clean; session and handoff refreshes remain uncommitted.
