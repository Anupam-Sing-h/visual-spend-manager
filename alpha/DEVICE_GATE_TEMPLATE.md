# Device gate note: TEMPLATE

Store completed notes in gitignored `aura-spend/qa-evidence/gate-<ticket>-<slug>.md` (append `-YYYY-MM-DD` when re-running a gate on a newer revision). Because `qa-evidence/` is gitignored and never travels with `git clone`, record a **redacted summary** (tested revision/deployment, date, observer, device categories, per-row `PASS` / `FAIL` / `UNRUN` / `DEFERRED` / `N/A` counts, and open issues, with no personal serials or local logs) in the PR description, handoff, roadmap entry, or issue comment.

- Ticket:
- Commit tested: (SHA and branch/ref)
- Build or deployment: (e.g. `https://aura-spend.vercel.app` deployment URL or `npx serve out`)
- Date: (YYYY-MM-DD)
- Tester:
- Observer: (`owner-reported` or `agent-observed`)
- Devices: (model + OS + mode per device: Safari / installed PWA / Android Chrome / desktop)
- Theme: (e.g. `frost-light` and one v2 theme)
- Reduce Motion: (`OFF` / `ON`, specify which rows cover each)
- Silent mode: (`OFF` / `ON`, mandatory for audio/tactile checks)

> **Test-data rule:** Use disposable synthetic data or an isolated/private browser profile for destructive rows (confirmations, deletes, vault wipe). Clear stale PWA caches if an installed home-screen build serves an older revision.

## Trigger checks

| # | Trigger | Expected (see / hear / feel) | Result | Notes |
| --- | --- | --- | --- | --- |
| 1 | | | `PASS` / `FAIL` / `UNRUN` / `DEFERRED` / `N/A` | |
| 2 | | | `PASS` / `FAIL` / `UNRUN` / `DEFERRED` / `N/A` | |

Rules:
- One row per trigger, no bundling (`"all good"` is not a result).
- Silent-mode and `prefers-reduced-motion: reduce` rows are mandatory for anything tactile, audible, or animated.
- Allowed results match [the handoff rulebook](HANDOFF_RULEBOOK.md#report-evidence-precisely): `PASS`, `FAIL`, `UNRUN`, `DEFERRED`, `N/A`. Never guess or average out unavailable hardware; mark it `UNRUN`.
- A `FAIL` on any required row fails the gate; record the rework details and build below.

## Gate verdict

- [ ] PASS: gate closed; roadmap and issue records may reference the redacted summary
- [ ] FAIL: rework (what failed, on which device/mode, and on which build/SHA)

---

## Sanitized inline example (for reference)

```markdown
- Ticket: P2-10 / #26
- Commit tested: 5b8fa34 (origin/main)
- Build or deployment: https://aura-spend.vercel.app (verified deployment matching 5b8fa34)
- Date: 2026-12-03
- Tester: Owner
- Observer: owner-reported
- Devices: iPhone (iOS 18, Safari + installed PWA); Android (Android 15, Chrome)
- Theme: frost-light
- Reduce Motion: OFF (rows 1 to 2), ON (row 3)
- Silent mode: ON (row 2)

| # | Trigger | Expected (see / hear / feel) | Result | Notes |
| --- | --- | --- | --- | --- |
| 1 | Quick-Log digit tap | See digit enter; hear neutral 660 Hz tick (iOS/Android); feel 8 ms buzz (Android) | PASS | Safari tab and PWA |
| 2 | iOS Silent switch ON + Sound Tick ON | See tap; hear tick (WebAudio plays in silent mode, per copy); feel none | PASS | Media volume at 50% |
| 3 | Reduce Motion ON + Quick-Log invalid digit | See no shake animation; hear 220 Hz error tick; feel [10,30] ms buzz (Android) | UNRUN | Android device unavailable; iOS PASS |
```
