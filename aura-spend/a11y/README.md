# Accepted accessibility exceptions

Issue #24 allows a public, owner-signed list of accepted accessibility exceptions when a fix would violate a frozen decision or a genuine platform limit. The audit fails on any violation that is not listed here, and it also fails when a listed exception no longer matches anything.

## Schema

```json
{
  "version": 1,
  "exceptions": [
    {
      "id": "legacy-frost-light-secondary-contrast",
      "route": "*",
      "rule": "color-contrast",
      "selector": "[data-theme=\"frost-light\"]",
      "reason": "The four legacy themes are frozen byte-for-byte by owner decision.",
      "owner": "Anupam",
      "signedOffAt": "2026-11-23",
      "reviewBy": "2027-02-28"
    }
  ]
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | Stable identifier used in reports and the stale check. |
| `route` | yes | Exact route name from the audit (`calendar`, `settings`) or `*` for every route. |
| `rule` | yes | Axe rule id, for example `color-contrast`. |
| `selector` | no | Substring of a violation target selector. Omit only when the rule is intentionally accepted everywhere on the route. |
| `reason` | yes | Why the fix is deferred or impossible without changing an accepted decision. |
| `owner` | yes | Person who signed off. |
| `signedOffAt` | yes | ISO date of the sign-off. |
| `reviewBy` | no | ISO date by which the exception must be re-reviewed. |

## Rules

- Keep entries narrow: one rule, one route and, where possible, one selector.
- Do not add a blanket file or rule disable to silence a finding.
- A matching exception is reported as accepted, not as a pass.
- Stale entries fail the audit so the list cannot rot.
- The owner signs off in the issue; this file is the public record.
- Run the audits with `A11Y_REPORT_ONLY=1` to collect findings, then remove the flag to enforce the gate.
