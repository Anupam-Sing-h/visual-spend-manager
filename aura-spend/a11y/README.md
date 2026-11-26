# Accessibility audit harness and accepted exceptions

Issue #24 allows a public, owner-signed list of accepted accessibility exceptions when a fix would violate a frozen decision or a genuine platform limit. The audit fails on any violation that is not listed here, and it also fails when a listed exception no longer matches anything or passes its `reviewBy` date.

## Schema

```json
{
  "version": 1,
  "exceptions": [
    {
      "id": "legacy-frost-light-contrast",
      "route": "*",
      "rule": "color-contrast",
      "reason": "The four legacy themes are frozen byte-for-byte by owner decision.",
      "owner": "Anupam",
      "signedOffAt": "2026-11-24",
      "reviewBy": "2027-02-28"
    }
  ]
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | Stable identifier used in reports and the stale check. |
| `route` | yes | Exact audit surface name (`calendar`, `settings`, `drawer-quicklog`) or `*` for every surface. |
| `rule` | yes | Axe rule id, for example `color-contrast`. |
| `selector` | no | Substring of a violation target selector. The selector is the violating element, not an ancestor such as `[data-theme]`; omit only when the rule is intentionally accepted everywhere on the surface. |
| `theme` | no | Boot theme the exception covers, for example `frost-light`. Omit when the exception applies regardless of theme. Every audit run records its observed boot theme, and a theme-scoped entry that stops matching fails the gate instead of silently masking. |
| `reason` | yes | Why the fix is deferred or impossible without changing an accepted decision. |
| `owner` | yes | Person who signed off. |
| `signedOffAt` | yes | ISO date of the sign-off. |
| `reviewBy` | no | ISO date by which the exception must be re-reviewed. Overdue entries fail the audit. |

## Current waivers

- `legacy-frost-light-contrast`: `color-contrast` on every surface, but only when the audit boots `frost-light` (the legacy default). The four legacy themes are frozen byte-for-byte by owner decision, so their secondary text fails AA and is not fixable without a visual change. The other three legacy themes are never audited; the v2 palettes are gated contrast-clean per theme by `e2e/a11y-theme-contrast.spec.ts`, so this waiver can never mask a v2 finding. Narrowed from rule-wide with owner sign-off on 2026-11-26.
- `page-zoom-disabled`: `meta-viewport` on every surface. Page zoom stays disabled because the tree uses custom pinch-zoom.

Both are owner-signed and due for review on 2027-02-28.

## What the audits cover

- **Axe routes.** WCAG 2.0/2.1/2.2 A and AA rules, plus best-practice rules only when their impact is critical or serious. Moderate and minor best-practice findings are not part of the gate.
- **Theme contrast.** `color-contrast` for porcelain, sandstone, evergreen and midnight across all 13 audited surfaces, booted through the app's own theme persistence at the default accent. Reports are `axe-theme-<theme>-<surface>.json`; no theme-scoped exception can match a v2 run. Accent-role AA for every v2 theme × accent pair is unit-gated in `src/test/theme-contrast.test.ts`.
- **44pt targets.** A bounding-box check with a 44x44 hit probe on the default surfaces, both reports sections, the QuickLog drawer, the category editor drawer and the filtered ledger at 320, 360, 390, 414 and 768 CSS px. Because it measures boxes, a painted arc inside a large SVG counts by its bounding box. `/dev/*` stays out of the public acceptance gate by owner decision.
- **Reduced motion.** Six surfaces under `prefers-reduced-motion: reduce`. The running-animation check is the primary signal; the computed-duration check is dominated by the global `0.01ms` override.

## Rules

- Keep entries narrow: one rule, one surface and, where possible, one selector.
- Do not add a blanket file or rule disable to silence a finding.
- A matching exception is reported as accepted, not as a pass.
- Stale or overdue entries fail the audit so the list cannot rot.
- The owner signs off in the issue; this file is the public record.
- Run the audits with `A11Y_REPORT_ONLY=1` to collect findings, then remove the flag to enforce the gate.
- `npm run e2e:a11y` runs the suite. Nightly runs it, and the PR `a11y` job runs it on every PR (advisory check; DEVOPS §6.1).
