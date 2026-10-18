# Device gate note — TEMPLATE
(copy to `aura-spend/qa-evidence/gate-<ticket>-<slug>.md` and fill; see `gate-p2-10-tick.md` in that folder for a filled example)

- Ticket:
- Commit tested:
- Date:
- Tester:
- Devices: (model + OS + app mode per device: Safari / installed PWA / Android Chrome / desktop)

## Trigger checks

| # | Trigger | Expected | Result | Notes |
|---|---------|----------|--------|-------|
| 1 | | | pass / fail | |
| 2 | | | pass / fail | |

Rules: one row per trigger, no bundling ("all good" is not a result).
Silent-mode and reduced-motion rows are mandatory for anything tactile or animated.
A fail on any row fails the gate — record the rework note, do not average it out.

## Gate verdict

- [ ] PASS — gate closed, roadmap line may say so
- [ ] FAIL — rework: (what, where, build it was seen on)
