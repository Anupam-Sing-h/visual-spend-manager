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
| `legacy-frost-light-contrast` | `color-contrast` | Every surface at the `frost-light` boot | The four legacy themes are frozen byte-for-byte and `frost-light` is the default; v2 themes are gated per theme by the contrast sweep. | 2026-11-24; narrowed 2026-11-26 in #42 | 2027-02-28 |
| `page-zoom-disabled` | `meta-viewport` | Every surface | Page zoom stays disabled because the tree uses custom pinch-zoom. | 2026-11-24 | 2027-02-28 |

The contrast waiver is scoped to the `frost-light` default boot (owner sign-off 2026-11-26, [#42](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/42)). The other three legacy themes are frozen byte-for-byte and not audited; the v2 palettes are gated contrast-clean per theme, so the waiver can never mask a v2 finding.

## Limits and deferred scope

- No physical iOS Safari, installed-PWA or Android Chrome pass, and no VoiceOver/TalkBack session. The device-width evidence is Chromium viewport emulation.
- The target sweep is bounding-box based; painted arcs and pointer-only chart marks can be measured by their box or skipped.
- Axe and motion run at the Playwright default 1280x720; only the target sweep sets 320/360/390/414/768.
- The v2-theme sweep runs at the default accent only; accent-role AA for every v2 theme × accent pair is unit-gated in `src/test/theme-contrast.test.ts` against the real tokens. The sweep's Chromium run also renders the sRGB fallbacks, not the P3/OKLCH wide-gamut overrides.
- The following states are not in the gate: day-detail drawer controls, expanded QuickLog tag/receipt remove, modal close buttons (restore, currency, iOS install, password reveal) and filter-menu option rows. `PeakDaysList` pressed-state semantics were corrected in #42 follow-up 4: the semantics are unit-gated, and the e2e gate scans the reports-trends surface at rest without pressing a row.
- PR CI still skips `e2e:a11y`; enforcement is nightly-only, so a regression can sit for up to a day.

## Follow-ups

1. Physical-device accessibility spot-check using `alpha/DEVICE_GATE_TEMPLATE.md`; a prepared checklist is at `aura-spend/qa-evidence/gate-24-a11y-2026-11-25.md` (gitignored; not filled).
2. v2-theme contrast audit and a narrower contrast waiver where possible. → SHIPPED (owner 2026-11-26): `e2e/a11y-theme-contrast.spec.ts` gates all four v2 palettes × 13 surfaces; the waiver is narrowed to the frost-light boot, see the follow-up record below.
3. Run `e2e:a11y` on PRs or add it to the required check set. → SHIPPED (owner 2026-11-26): the PR `a11y` job in `.github/workflows/ci.yml` runs the full 77-test gate on every PR as an advisory check; nightly enforcement is unchanged (DEVOPS §6.1).
4. Bottom navigation: remove the nested `role="tablist"`/`role="tab"` semantics (it already renders `<nav aria-label="Primary">` with `aria-current="page"`); reconcile `PeakDaysList` pressed state. → SHIPPED (owner 2026-11-26): the bar is a plain primary nav of links with `aria-current`; `PeakDaysList` rows toggle with `aria-pressed`.
5. A real text equivalent for the daily bar values beyond the average. → SHIPPED (owner 2026-11-26): `buildDailyBarSummary` enriches the chart's `role="img"` label, the sr-only note and the table caption with every day and amount, built pure and unit-tested in the chart a11y pack.
6. Branch and worktree cleanup for the merged a11y branches.

## Follow-up 1 record — v2-theme contrast audit (#42)

Owner decisions, 2026-11-26 ([#42](https://github.com/Anupam-Sing-h/visual-spend-manager/issues/42)): narrow the contrast waiver with a `theme` field on the exception schema; the sweep boots the app default accent and never touches accent storage; the `docs/a11y-audit-24` branch was verified byte-identical to main (PR #41) and needed no separate merge.

What shipped on `test/a11y-v2-theme-contrast` (base `e8a0908`):

- `e2e/a11y-theme-contrast.spec.ts`: 52 tests — porcelain, sandstone, evergreen, midnight × the 13 audited surfaces, booted through the app's own theme persistence, contrast-only axe scan, per-theme reports `axe-theme-<theme>-<surface>.json`. No signed exception currently matches a v2-theme run, and the frost-light-scoped waiver structurally cannot; adding a new unscoped exception is an owner sign-off recorded in the issue.
- `e2e/a11y-helpers.ts`: `theme` on the exception schema and in `applyExceptions`; every audit records its observed boot theme; shared `auditSurface`; contrast-only scan option; the audit now waits for the mount animations to settle before scanning (see the race note below).
- `a11y/accepted-exceptions.json` + `a11y/README.md`: `legacy-frost-light-contrast` narrowed to `"theme": "frost-light"`, sign-off 2026-11-26.
- `scripts/a11y-report.mjs`: separate theme-contrast summary section.
- Four v2-only contrast fixes (legacy rendering byte-identical): `DayCell` out-month cells keep full-contrast ink with a weight cue instead of 40% opacity; a `.chip-hairline` ink remap for the categories sub-count pill; the reports legend share drops its 90% dim; `PersistenceBanner` renders flat hairline cards with an `accent-ink` action link. `src/test/theme-contrast.test.ts` gained the chip-pair row (64 tests).
- Harness race found and fixed: cells fade in on a ~350ms mount stagger, and the old wait (fonts + 150ms) let axe scan mid-animation, producing nondeterministic phantom contrast findings on whichever cells were still fading. The default audit never saw this because the frost-light waiver absorbed it; the unwaived sweep surfaced it. The audit now waits for `document.getAnimations()` to empty.

Verification (agent-observed, `e8a0908` + the working changeset, 2026-11-26):

| Check | Result |
| --- | --- |
| typecheck, lint | PASS; lint exits 0 with 2 pre-existing warnings |
| Affected unit files (serial) | PASS: theme-contrast 64, CalendarGrid 10, WeekView 20, CalendarHeatmap 3, CategoriesSection 8, CategoryManagerView.integration 26, SettingsMain 6, BackupScreen 3 |
| Static export | PASS; 34.5 s, 14 manifest page entries |
| `npm run e2e:a11y`, gate on | PASS 77/77 (25 default + 52 sweep), 246.3 s |
| Per-theme reports | PASS: 52 files, 0 violations, 0 unexcepted across all four themes |
| Default audit with narrowed waiver | PASS: 13 reports, 24 violations all accepted, 0 unexcepted, 0 stale, 0 overdue |

Post-merge evidence (2026-11-26): PR #43 CI was green on head `0c3cd2e` ([run 45798098513](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/45798098513)), and the Nightly on merged main ran the 77-test a11y gate in 6m48s ([run 45810203564](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/45810203564)) — +3m14s over the pre-sweep 3m34s job, inside the estimated range. The PR-side a11y job measurement is recorded in DEVOPS §6.1.

## Closeout

This document records the 2026-11-26 owner acceptance. #24 is ready to close on the automated evidence above; the physical-device spot-check is a follow-up and does not block P3.
