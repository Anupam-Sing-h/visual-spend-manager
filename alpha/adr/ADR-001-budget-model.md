# ADR-001: Unified Budget Model

- **Status:** Accepted (owner-approved 2026-10-20).
- **Date:** 2026-10-20.
- **Issue:** #19, "Budget-model ADR must precede overspend/onboarding work."
- **Supersedes:** the implicit two-independent-budget model in the shipped code.
- **Decision owner:** project owner.

## 1. Context

AuraSpend currently has two budget systems that share one spend stream:

1. A per-month `MonthlyBudgetConfig.totalBudgetCapCents`, with optional
   `dailyBurnCapCents` and `paydayStartDay`
   (`aura-spend/src/types/models.ts:111-116`).
2. A global `CategoryNode.monthlyBudgetCapCents` on every taxonomy node
   (`aura-spend/src/types/models.ts:38-46`).

Neither system is stored as a function of the other, and no invariant relates
them. Category caps roll up additively today:

```text
Cap[node] = (node.monthlyBudgetCapCents ?? 0) + sum(Cap[child])
```

(`aura-spend/src/utils/categoryTree.ts:16-23`).

This produces concrete contradictions:

- The month can be over budget while no category root is over. The overspend
  sheet then has no category driver to explain the overage
  (`aura-spend/src/components/drawers/OverspendSheet.tsx:383-403`).
- A parent cap plus capped children is additive in the tree, but the
  Hare-Niemeyer allocation panel treats the parent cap as an envelope split
  exactly across children. Saving the parent after allocation can double the
  rolled-up cap (`AllocationPanel.tsx`, `CategoryEditDrawer.tsx:397-410`).
- Exactly 100% has different meanings across category bars, the heatmap, and
  the KPI (`budgetProgress.ts:13-16`, `heatBands.ts:74-77`,
  `projection.ts:61-65`).
- A zero cap has at least six different meanings across surfaces, including
  "no budget," "zero ceiling," and "over by the full spend."
- Category caps are global, while FR-CAT-07 says month stepping re-scopes
  "budget rollups." Only spend actually changes with the month today.
- Reports call projected over "Over budget," while the calendar KPI's over
  state is based on actual spend.

These are not isolated UI bugs. They are different answers to "what is a
budget?" Issue #10's concrete dead end was fixed, but its residual all-capped
attribution question belongs here. Issues #12, #13, #14, and #18 depend on the
answer.

## 2. Decision

Adopt a **month-primary ceiling model with optional soft category
sub-envelopes**.

- The month budget is the top-level envelope and the only source of the
  product's "over budget" state.
- Category caps are optional planning targets inside the month. They are
  attention signals, not a second "over budget" truth and not a logging block.
- The month budget is never derived from category caps. Category caps are
  never derived from the month automatically.
- Category caps roll up as envelopes, not as additive amounts.
- Over-allocation is an explicit planning warning. It never silently rewrites
  user data and never blocks logging.
- The model needs no new table and no Dexie version bump. It is a semantic
  change with a migration story.

## 3. Vocabulary

Use these terms consistently in UI, tests, and docs:

| Term | Meaning |
|---|---|
| Month budget | The selected month's `totalBudgetCapCents`, when greater than zero. |
| Month over | Actual month expense is strictly greater than the month budget. This is the only "over budget" state. |
| At limit | Actual spend equals the cap exactly. Use the coral limit accent, but do not say "over by." |
| Projected over | The end-of-month projection is greater than the cap. Always label it "projected" or "over pace," never plain "over budget." |
| Category cap | An optional subtree target on a category node. |
| Category over | Actual subtree spend is strictly greater than the category cap. Say "over category target," not "over budget." |
| Uncapped | No positive month or category cap. Uncapped spend still counts toward the month. |
| Over-allocated | The sum of child caps exceeds the parent cap, or the sum of root caps exceeds the month budget. This is a planning warning. |
| Unallocated | A cap has room not assigned to a child or root. It is not an error. |

## 4. Rules

### 4.1 Month budget

1. A positive month cap is the hard accounting ceiling for that month. It does
   not block saves.
2. Missing, `undefined`, or `0` means "no month budget" on every surface. A
   stored zero is normalized to "no budget" in reads and should be normalized
   on the next write.
3. The month cap is editable independently. It is not required to equal the sum
   of category caps.
4. The month KPI's actual over state is based on actual spend, not projection.
   Projection remains a forecast and must be labeled as such.
5. The month budget remains per-month. It does not become a recurring template
   in this ADR.

### 4.2 Category caps

1. A positive category cap is the envelope for that node's whole subtree.
2. Missing, `undefined`, or `0` means no own cap. Section 4.3 derives the
   effective cap from children when there is no own cap. A node is uncapped
   only when its effective cap is zero, and then has no category-over state.
3. Category caps are global recurring targets in this ADR. They are not
   month-specific. Month stepping re-scopes spend; it does not create a new cap
   for each month. FR-CAT-07 must be amended to say this explicitly.
4. Category caps are soft. Being over a category target never blocks a save and
   never changes the month's over state by itself.
5. The system Uncategorized category from #12 is always uncapped and is never a
   budget target. Its spend is diagnostic uncapped spend when the month is over.

### 4.3 Category rollup

Replace the additive rule with envelope semantics:

1. If a node has its own positive cap:
   - `totalBudgetCapCents = own cap`.
   - Child caps are optional slices inside that cap.
   - Do not add the parent's own cap to child caps.
   - If `sum(child caps) > own cap`, mark the parent over-allocated.
   - If `sum(child caps) < own cap`, the remainder is unallocated.
2. If a node has no own cap:
   - `totalBudgetCapCents = sum(child caps)`.
   - This is a local derivation, not a month-cap derivation.
   - If no child has a cap, the node is uncapped.
3. Spend rollup is unchanged: `Spent[node] = direct spend + sum(Spent[child])`.
4. Category attention is evaluated at every node, not only roots. A child can be
   over its slice while its parent is under the parent envelope. Parent cards
   should surface "a sub-category is over" without adding the child overage to
   the parent's overage.
5. This is a behavior change from the current additive rollup. Existing
   parent-plus-child cap data is not rewritten; it is interpreted under the new
   rule and may display as over-allocated until the user reconciles it.

### 4.4 Month and category relationship

1. There is no hard requirement that root category caps sum to the month cap.
2. If `sum(root caps) > month cap`, show an over-allocation warning. Do not
   block, clamp, or silently lower a cap.
3. If `sum(root caps) < month cap`, show the unallocated remainder as
   information, not as an error.
4. Uncapped root spend counts toward the month. It is not excluded from the
   month's over state.
5. New categories and the system Uncategorized category start uncapped. Nothing
   is auto-allocated from the month budget.

### 4.5 Over and boundary semantics

1. "Over" means strictly greater than the cap for both month and category.
2. Exactly 100% is "at limit" and uses the coral limit accent, but the overage
   copy is not shown. The existing category `budgetProgress` near-at-100 result
   may remain as the internal band; the UI vocabulary must say "at limit," not
   "over."
3. Month near remains at 75% or more, matching FR-CAL-05.
4. Reports' projection status remains "projected over" or "over pace."
5. Category bars keep their 75% near threshold and 100% limit state. The ADR does
   not create a second boundary vocabulary.

### 4.6 Over-attribution

When the month is over, the diagnostic order is:

1. Root category targets that are over.
2. Uncapped root spend, including the system Uncategorized category.
3. The over-allocation gap, meaning `sum(root caps) - month cap` when positive.

These are explanations, not additive components of the month overage. The UI
must not imply that the three buckets sum to the month over amount. Child-level
overages are drill-down detail, not additional root overage.

The all-capped case is now explainable:

- If every root is capped, no root is over, and the month is over, then either
  root caps sum above the month cap (over-allocation) or spend exists in an
  uncapped node. The overspend sheet must say which. It must never say "nothing
  is over budget" while the month is over.

Category-over with month-under remains a category attention signal. It does not
open the month overspend sheet.

## 5. Consequences

### 5.1 Product and UI

- The month is the primary budget surface. Category caps are secondary targets.
- The overspend sheet always has an explanation and a next action when the month
  is over.
- Category Manager attention and rings must handle child-over-parent-under.
- Copy must distinguish "over budget" (month), "over category target"
  (category), "at limit" (exactly 100%), and "projected over" (forecast).
- Onboarding should introduce the month budget as the primary plan; category
  caps stay optional. #13 is rescoped accordingly.
- The actuals-based proposal in #18 proposes a month budget. It may later
  suggest category targets, but it must not require full allocation.

### 5.2 Engineering

- `categoryTree.ts` rollup semantics change from additive to envelope.
- `CategoryManagerView`, `OverspendSheet`, category cards, tree badges, and
  report copy need the new vocabulary.
- `budgetProgress` may keep its pure band math, but every consumer must treat
  zero as no budget and 100% as at-limit rather than over.
- `dailyBurnCapCents` remains an optional heatmap calibration only. It does not
  create a second budget or over state. `paydayStartDay` remains out of scope
  and dormant.
- No new table, no new dependency, no Dexie version bump. The model is a
  semantic migration over existing rows.

### 5.3 Migration

- No data rewrite is required for a first implementation.
- Existing parent-plus-child caps are interpreted as an envelope: parent cap
  wins, child caps are slices. If child caps exceed the parent cap, the UI shows
  over-allocated and does not change the values.
- Existing month caps below the sum of root caps show over-allocated.
- Existing zero caps are read as no budget. User-facing editors continue to
  reject zero.
- A one-time in-app notice may be needed when an existing vault first shows
  over-allocated values. That is #14 UX, not #19.
- The migration story must stay I04-safe: no destructive rewrite, no schema
  change, no silent cap changes.

## 6. Alternatives considered

### 6.1 Independent envelopes (rejected)

The month and category caps stay unrelated; both are valid. This is closest to
today's behavior and needs no migration, but it preserves two meanings of
"budget" and leaves the additive-versus-allocation contradiction unresolved. It
does not satisfy #14's "one coherent model" goal.

### 6.2 Derived model (rejected)

Either the month budget is the sum of root caps or category caps are an
allocation of the month. This gives one source of truth, but it forces full
category allocation, breaks optional category caps, and makes uncategorized
logging (#12) a second-class path. The migration and onboarding cost are high.

### 6.3 Hard allocation (rejected as default)

Enforce `sum(root caps) <= month cap` and block or auto-adjust violations. This
is coherent but too rigid for a quick-logging app and would make a month-budget
change rewrite or reject category plans. Over-allocation is kept as a warning,
not a hard constraint.

## 7. Rescope

- **#10 (closed):** the concrete dead end is fixed. The residual all-capped
  attribution is answered by section 4.6. No new #10 code is authorized by this
  ADR.
- **#12:** proceed only after this ADR is approved. The dedicated Uncategorized
  system category is cap-less and compatible. It is not a budget target and is
  never auto-allocated.
- **#13:** onboarding introduces the month budget only. Category caps remain
  optional. Skip leaves the month uncapped.
- **#14:** the implementation ticket for this model: envelope rollup, copy,
  attention at every node, migration/notice, and tests.
- **#18:** propose month budgets from actuals first. Category targets may be a
  later suggestion, not a requirement.

## 8. Approved decisions (owner 2026-10-20)

1. **Approved:** month-primary ceiling model with soft optional category
   sub-envelopes.
2. **Approved:** envelope rollup for parent/child caps, replacing additive
   rollup. This is the largest semantic change.
3. **Approved:** category caps remain global recurring targets for now; they do
   not become per-month caps in this ADR.
4. **Approved:** over-allocation is a warning, not a hard block.
5. **Approved:** ADR location `alpha/adr/ADR-001-budget-model.md`, with linked
   PRD/TECH amendments.

This ADR is documentation-only. The model implementation, migration notice,
and test updates belong to #14.

## Onboarding follow-up, owner 2026-10-21, issue #13

The owner approved expense-first onboarding with no required budget step. The calendar introduces optional month budgeting through the viewed month editor. Category targets remain optional, and missing or zero month budgets keep actual heatmap cells neutral. This replaces the earlier #13 sequencing requirement; #18 may propose a month budget from actuals later.
