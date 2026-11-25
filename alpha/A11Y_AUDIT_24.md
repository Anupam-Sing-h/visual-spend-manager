# Issue #24 accessibility audit and closeout

Updated: 2026-11-26
Status: automated acceptance; physical-device spot-check deferred
Issue: [#24](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/24)
Merged work: PR [#39](https://github.com/Anupam-Sing-h/visual-spend-manager/pull/39) (`d9cd044`), PR [#40](https://github.com/Anupam-Sing-h/visual-spend-manager/pull/40) (`887f285`)

## Scope and decision

Issue #24 asked for one dedicated accessibility pass: axe coverage on all routes, every interactive element reachable and named, 44pt targets verified at device widths, reduced-motion verified per surface, and findings fixed or explicitly accepted.

The owner accepted the automated device-width audit as the acceptance evidence on 2026-11-26. The sweep covers 320, 360, 390, 414 and 768 CSS px, which meets the automated reading of the issue's "device-width target audit" wording. A physical iOS/Android pass with VoiceOver/TalkBack was not run and is deferred to a separate follow-up.

## What shipped

- An opt-in audit harness under `aura-spend/a11y/` and `aura-spend/e2e/a11y-*.spec.ts`:
  - Axe on 9 routes, both reports sections and the QuickLog and category drawers.
  - 44pt target sweep on 14 surfaces at five viewport widths.
  - Reduced-motion checks on six surfaces.
  - Signed exceptions, a report generator and a global evidence reset.
- `npm run e2e:a11y` runs the gate; the default `npm run e2e` selection ignores it.
- Nightly runs the a11y job, summarizes the evidence and uploads a 90-day artifact.
- Fixes in PR #39 and #40:
  - Settings and theme switches: `aria-labelledby`, whole-row 44pt targets and `aria-describedby` descriptions.
  - `<main>` landmark restored.
  - Category legend converted to real list markup.
  - Donut SVG uses `role="group"` for its focusable segments; daily bars use `role="img"` with the data table as the equivalent.
  - 44pt: shared tabs, ledger presets/filters/clear/export, reports export, Trends arrows, categories search, persistence controls, back links, print controls, legend, QuickLog toggles, category swatches/icons/budget cap.
  - Legend, ranked rows and donut segments share `aria-pressed`.

## Verification

| Check | Result | Evidence |
| --- | --- | --- |
| A11y suite, enforce | PASS, 25/25 | `npm run e2e:a11y` |
| Axe | PASS: 13 surfaces, 24 violations all covered by the two signed exceptions, 0 unexcepted, 0 stale, 0 overdue | Artifact `nightly-a11y` |
| 44pt targets | PASS: 1,360 checks at 5 viewport widths across 14 surfaces, 0 failures | Artifact `nightly-a11y` |
| Reduced motion | PASS: 6 surfaces, 0 running/slow findings | Artifact `nightly-a11y` |
| Nightly | PASS: run [`45483680518`](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/45483680518), a11y job 3m34s; artifact expires 2027-02-22 | GitHub Actions |
| PR #40 CI | PASS: [`45478748349`](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/45478748349) | GitHub Actions |
| Post-merge main CI | PASS: [`45483631984`](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/45483631984) | GitHub Actions |
| PR #39 CI | PASS: [`45354673196`](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/45354673196) | GitHub Actions |
| Size gates | PASS: Calendar 190.80/215, Reports 5.80/40, Ledger 1.49/55, Print 5.26/20 kB gzip | PR #40 CI |
| Unit | PASS: 131 files / 1392 tests | Main CI [`45483631984`](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/45483631984) |

The nightly artifact contains the 13 axe reports, five target reports, six motion reports and `summary.md`; its expiry was read back on 2026-11-24.

## Signed exceptions

| Id | Rule | Scope | Reason | Signed | Review |
| --- | --- | --- | --- | --- | --- |
| `legacy-frost-light-contrast` | `color-contrast` | Every surface | The four legacy themes are frozen byte-for-byte and `frost-light` is the default; v2 themes get their own audit. | 2026-11-24 | 2027-02-28 |
| `page-zoom-disabled` | `meta-viewport` | Every surface | Page zoom stays disabled because the tree uses custom pinch-zoom. | 2026-11-24 | 2027-02-28 |

The contrast waiver is intentionally rule-wide. It currently covers whichever theme the audit runs; the v2-theme contrast audit is a follow-up.

## Limits and deferred scope

- No physical iOS Safari, installed-PWA or Android Chrome pass, and no VoiceOver/TalkBack session. The device-width evidence is Chromium viewport emulation.
- The target sweep is bounding-box based; painted arcs and pointer-only chart marks can be measured by their box or skipped.
- Axe and motion run at the Playwright default 1280x720; only the target sweep sets 320/360/390/414/768.
- The following states are not in the gate: day-detail drawer controls, expanded QuickLog tag/receipt remove, modal close buttons (restore, currency, iOS install, password reveal), filter-menu option rows and `PeakDaysList` pressed-state semantics.
- PR CI still skips `e2e:a11y`; enforcement is nightly-only, so a regression can sit for up to a day.
- The signed contrast waiver means the contrast gate is effectively closed until the v2-theme audit lands.

## Follow-ups

1. Physical-device accessibility spot-check using `alpha/DEVICE_GATE_TEMPLATE.md`; a prepared checklist is at `aura-spend/qa-evidence/gate-24-a11y-2026-11-25.md` (gitignored; not filled).
2. v2-theme contrast audit and a narrower contrast waiver where possible.
3. Run `e2e:a11y` on PRs or add it to the required check set.
4. Bottom navigation: remove the nested `role="tablist"`/`role="tab"` semantics (it already renders `<nav aria-label="Primary">` with `aria-current="page"`); reconcile `PeakDaysList` pressed state.
5. A real text equivalent for the daily bar values beyond the average.
6. Branch and worktree cleanup for the merged a11y branches.

## Closeout

This document records the 2026-11-26 owner acceptance. #24 is ready to close on the automated evidence above; the physical-device spot-check is a follow-up and does not block P3.
