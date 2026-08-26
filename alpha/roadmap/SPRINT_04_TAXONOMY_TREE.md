# Sprint 04 — Category Taxonomy & Spatial Tree Graph

**Status:** ✔ complete (see `reports/SPRINT_04_REPORT.md`)  
**Phase:** 1 · **Depends on:** Sprint 02 (can run parallel to Sprint 03 after S02) · **Tickets:** 7 · **Screens:** 7–9

**Session context to load:** master protocol · `@alpha/PRD.md` (§6.2, §7.6) · `@alpha/TECH_STACK.md` (§8.2/§8.3 algorithms, §15 SVG conventions) · `@design/UI_DESIGN_SPEC.md`  
**Stitch context:** `../../stitch/screens/11d7a189ceb64210ae5013543197460a_category_manager.html` · `e3b9bb1520754c80a79e67233b9dbf32_category_tree_graph.html` · `bd66650bac3e4f4da2852dfef351918c_add_edit_category_modal.html`

### 🚀 Quick Launch (paste into a fresh AI chat)

```text
You are implementing Sprint 04 of AuraSpend v4.0-alpha.
Work order: @alpha/roadmap/SPRINT_04_TAXONOMY_TREE.md  (this file)
Priority: this file → @alpha/TECH_STACK.md (§8.2 Hare-Niemeyer, §8.3 rollups, §15 SVG
        conventions) → @alpha/PRD.md (§7.6) → @alpha/DEVOPS.md → @design/UI_DESIGN_SPEC.md
Stitch context: three screen HTMLs listed above — visual acceptance criteria.
Preflight: Sprint 02 complete (category repository + reparent/delete-guard APIs live).
Parallel rule: may run CONCURRENTLY with Sprint 03 in a separate git worktree
(DEVOPS §2) — never share a branch with another session.
Tickets strictly S04-T01 … T07. End with the Sprint Report (per-ticket evidence).
```

---

## Sprint Objective
Deliver the strict two-tier taxonomy system: managed lists with live rollups, an animated spatial tree visualization with bezier connectors, bulletproof CRUD semantics (archive/reparent/delete-guard), and the Hare-Niemeyer allocation UI that makes budget splitting provably lossless.

## Prerequisites
- [x] Categories repository + rollup-capable tree hydration available (S02-T05).
- [x] Drawer/modal primitives from S01/S03 patterns established. *(vaul sheet pattern established in-sprint by T03; S03 drawer host remains independent.)*

## Ticket Tracker
| ID | Ticket | Status |
| :--- | :--- | :--- |
| S04-T01 | Tree hydration & bottom-up rollups (`useCategoryTree`) | ✔ |
| S04-T02 | Category Manager list view | ✔ |
| S04-T03 | Add/Edit Category modal & validation | ✔ |
| S04-T04 | Archive & delete-guard guided flows | ✔ |
| S04-T05 | Spatial Tree Graph & node inspector | ✔ |
| S04-T06 | Hare-Niemeyer budget distribution UI | ✔ |
| S04-T07 | Reparent & reorder interactions | ✔ |

---

### S04-T01 — Tree Hydration & Bottom-Up Rollups
- **Depends on:** S02-T05, S02-T09
- **Objective:** One shared computation producing hydrated `CategoryTreeItem[]` with exact rollups consumed by manager, graph AND reports later.
- **Spec:** TECH §8.3 post-order rule; §7 `getCategoryTree`.
- **Invariants:** I01, I10/I11.
- **Deliverables:** `hooks/useCategoryTree.ts` + pure `hydrateCategoryTree(nodes, spendMap, budgetCap?)` helper.
- **Verification:**
  - [ ] Golden tree fixtures: nested sums equal manual folds; parent cap aggregation includes child caps where set (documented precedence rules tested).
  - [ ] Cycle-proof (repository prevents them anyway — defense-in-depth assertion).
  - [ ] Live updates: adding tx to a leaf bumps every ancestor's rollup without remount (reactive integration test).
  - [ ] Memoized recomputation cost < frame budget on 100-node synthetic forest (perf micro-test logged).

### S04-T02 — Category Manager List View
- **Depends on:** S04-T01
- **Objective:** Screen 7 list segment: parent cards (icon/color/spend-vs-budget bar) with collapsible sub rows.
- **Spec:** PRD FR-CAT-05 (display half), Screen 7 + stitch `11d7a189…`.
- **Invariants:** I16, I18 flat cards.
- **Deliverables:** `categories/page.tsx` list segment; progress-bar component (pure % math util).
- **Verification:**
  - [ ] Progress bars: 0%, partial, exactly-at-budget, over-budget renderings snapshotted; over-budget styling distinct.
  - [ ] Counts badge (parents/subs) accurate; expand/collapse state preserved during live updates.
  - [ ] Segment switch to tree (T05 placeholder) keeps scroll position context (state test).
  - [ ] Row targets ≥44pt; currency values tabular.

### S04-T03 — Add/Edit Category Modal & Validation
- **Depends on:** S04-T02
- **Objective:** Create/edit sheet enforcing every taxonomy rule at the form boundary.
- **Spec:** PRD FR-CAT-01; Screen 9 + stitch `bd66650b…` (name uniqueness per parent, 6-hue palette, lucide icon grid, optional cap as integer cents, parent selector depth≤2).
- **Invariants:** I01 (cap input string→cents via money util), I15 n/a.
- **Deliverables:** `drawers/CategoryEditDrawer.tsx` bound to `CategoryNodeSchema`; live icon preview.
- **Verification:**
  - [ ] Duplicate name under same parent rejected inline; same name under different parent allowed (tests).
  - [ ] Budget cap keystrokes flow through parseAmountToCents (float-impossible fuzz).
  - [ ] Parent selector offers roots-only for new nodes and depth-valid options for edits (option-list unit tests).
  - [ ] Icon picker renders curated lucide subset w/ live preview swap; color palette limited to curated six.

### S04-T04 — Archive & Delete-Guard Guided Flows
- **Depends on:** S04-T03
- **Objective:** Non-destructive lifecycle: archive hides from pickers; delete blocked with guided reassignment.
- **Spec:** PRD FR-CAT-03/04; repository contracts from S02-T05.
- **Carry-over (S02 report deviation #6):** the repository now ALSO blocks deletion while **active child categories** exist (typed blocker count). The guided flow must resolve TWO blocker classes distinctly: referencing transactions (→ bulk reassign) and active children (→ reparent-children-first, or archive-subtree-instead). Surface both counts separately in the blocker summary sheet.
- **Deliverables:** archive toggle in edit sheet + context menu; delete attempt → blocker summary sheet → bulk-reassign target picker → confirm.
- **Verification:**
  - [ ] Archived category vanishes from quick-log chips/pickers but historical reports unchanged (cross-page integration assertions).
  - [ ] Delete-with-transactions shows exact count + reassignment completes with zero orphan checks passing (integration).
  - [ ] Unarchive restores pickability; destructive confirm required; undo not offered here (hard op) — matches FR-X-04 exception documentation.

### S04-T05 — Spatial Tree Graph & Node Inspector
- **Depends on:** S04-T01
- **Objective:** Screen 8: SVG bezier branch connectors root→leaf, animated expand/collapse, tap-to-inspect drawer.
- **Spec:** PRD FR-CAT-05; stitch `e3b9bb15…`; TECH §15 a11y pattern adapted to custom SVG.
- **Invariants:** I18 (flat canvas + glass inspector), I21 (component lives behind categories route only).
- **Deliverables:** `tree/LinearTreeGraph.tsx`, `TreeNodeRow.tsx`, `BranchConnector.tsx` (layout math as pure functions), inspector drawer with rollup badges.
- **Verification:**
  - [ ] Layout math golden tests: connector endpoints match node anchors across 1/2/3-tier fixtures; no overlapping rows (bounding-box assert).
  - [ ] Expand/collapse animates via transform/opacity only (reduced-motion honored); 60fps assertion via Playwright trace long-task check.
  - [ ] Inspector shows node + children rollups matching T01 values exactly.
  - [ ] Accessible name per node ("Food & Dining, 42% of monthly spend"); keyboard navigable.

### S04-T06 — Hare-Niemeyer Distribution UI
- **Depends on:** S04-T03, S02-T11
- **Objective:** Splitting a parent cap among children through the allocator with visible exact-sum guarantee.
- **Spec:** PRD FR-CAT-06; TECH §8.2.
- **Deliverables:** allocation panel in edit sheet (weight inputs or % steppers per child) → preview allocations → apply persists caps.
- **Verification:**
  - [ ] Preview ALWAYS sums to parent (property test through real allocator); UI displays the guarantee line (e.g., "Splits exactly: 100,000¢").
  - [ ] Weight edits round-trip: change→preview updates <50ms for 20 children.
  - [ ] Persisted caps re-read equal preview exactly (no float crept between preview/persist).
  - [ ] Zero-weight children excluded gracefully; single-child edge passes straight through.

### S04-T07 — Reparent & Reorder Interactions
- **Depends on:** S04-T02, S02-T05 reparent API
- **Objective:** Mobile-appropriate move semantics (long-press → move mode or explicit "Move" action; no drag library dependency).
- **Spec:** PRD FR-CAT-02; repository reparent contract.
- **Deliverables:** move-mode UI (pick new parent + position), orderIndex updates through repository.
- **Verification:**
  - [ ] Move into own descendant impossible (UI mirrors repo cycle-guard; integration test).
  - [ ] Sibling reordering persists dense indexes; manager + tree reflect new order post-refresh.
  - [ ] Rollups remain correct immediately after any move (S04-T01 invariants re-run as integration).

## Sprint Exit Criteria
All tickets ✔ · taxonomy rules proven by automated suite · tree visuals approved vs stitch · Hare-Niemeyer UI demo recorded · suite green · sprint report.
