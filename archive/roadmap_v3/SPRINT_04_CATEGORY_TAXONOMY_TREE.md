# Sprint 04 — Two-Tier Category Taxonomy, Spatial Tree Graph & Budget Rollups

**Sprint Goal:** Implement the complete 2-Tier Category Taxonomy system, including the Category Manager (Grouped List View), the interactive Spatial 2D Category Tree Canvas with SVG orthogonal bezier spline connectors, the Liquid Glass Node Inspection Sheet, and the Add/Edit Category Modal with live icon previews and Hare-Niemeyer budget validation.

**Target Screens & Local Prototypes:**
- **Screen 7: Category Manager — List View** ([`stitch/screens/11d7a189ceb64210ae5013543197460a_category_manager.html`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/screens/11d7a189ceb64210ae5013543197460a_category_manager.html))
- **Screen 8: Category Tree Graph — Spatial Canvas** ([`stitch/screens/e3b9bb1520754c80a79e67233b9dbf32_category_tree_graph.html`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/screens/e3b9bb1520754c80a79e67233b9dbf32_category_tree_graph.html))
- **Screen 9: Add/Edit Category Modal** ([`stitch/screens/bd66650bac3e4f4da2852dfef351918c_add_edit_category_modal.html`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/screens/bd66650bac3e4f4da2852dfef351918c_add_edit_category_modal.html))

---

## 1. Stories & Ticket Breakdown

### Story 4.1: Category Manager — 2-Tier Grouped List View
*Objective:* Build the Tab 2 category management dashboard with expandable parent category cards, sub-category rows, and over-budget indicators.

#### Ticket 4.1.1: Screen 7 — Category Manager (List View)
* **Target Files:** `src/app/(shell)/categories/page.tsx`, `src/components/categories/CategoryListCard.tsx`, `src/components/categories/SubCategoryRow.tsx`
* **References:** [`UI_DESIGN_SPEC.md` §6 Screen 7](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L418-L460)
* **Implementation Steps:**
  1. Header with "Categories" title, `[ 🌳 Tree View ]` switcher button (links to `/categories/tree`), and `[ (+) Add ]` trigger.
  2. Search input filtering categories in real time.
  3. Parent Category Cards (Flat solid `#FFFFFF` cards, 1px border `#E5E5EA`):
     - Food & Dining: $850.00 / $1,000 (85% used, safe).
     - Sub-category list (Groceries $520, Restaurants $210, Cafes $65 - Over Budget by $15 with Pale Coral red bar, Delivery $55).
  4. Collapsible accordion expansion/collapse with Framer Motion spring physics.

---

### Story 4.2: Spatial 2D Category Tree Graph Canvas
*Objective:* Render a 2D interactive org-chart style hierarchy with SVG bezier connecting splines, node cards, and zoom/pan controls.

#### Ticket 4.2.1: Screen 8 — Spatial Tree Graph & Connector Splines
* **Target Files:** `src/app/(shell)/categories/tree/page.tsx`, `src/components/tree/CategoryTreeCanvas.tsx`, `src/components/tree/TreeNodeCard.tsx`, `src/components/tree/SvgSplineBranch.tsx`
* **References:** [`UI_DESIGN_SPEC.md` §6 Screen 8](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L461-L505)
* **Implementation Steps:**
  1. Canvas header with subtitle (`6 categories · 22 sub-categories`) and `[ List View ]` toggle.
  2. 100% Flat Content Canvas with smooth panning and zooming (`- / +`).
  3. Row 1: Parent nodes (96×60pt) with icon badge, title, and spend/budget figures.
  4. Clean 1.5px orthogonal bezier connector lines (`SvgSplineBranch`) extending from parent nodes into child nodes.
  5. Row 2: Sub-category nodes (80×46pt) with category color dots.
  6. Selected State: Tapping "Cafes & Coffee" applies a 2px `#007AFF` ring, pale blue tint, turns the connecting spline line blue, and opens the **Node Edit Bottom Sheet**.

#### Ticket 4.2.2: Screen 8 (Bottom Sheet) — Liquid Glass Node Inspection Sheet
* **Target Files:** `src/components/tree/NodeInspectorDrawer.tsx`
* **Implementation Steps:**
  1. Refractive Liquid Glass bottom sheet covering ~45% viewport height.
  2. Breadcrumbs: `Food & Dining › Cafes & Coffee`.
  3. Spend & Budget stats: `$65.00 Spent` / `$50.00 Budget (130%)` with Pale Coral overage tag.
  4. Curated color palette swatch selector.
  5. CTA `[ ✏️ Edit Details ]` navigating to Screen 9.

---

### Story 4.3: Add & Edit Category Modal with Hare-Niemeyer Validation
*Objective:* Build the full-screen category creation/editing modal with dynamic icon preview, 6-color palette picker, and Hare-Niemeyer budget rollup validation.

#### Ticket 4.3.1: Screen 9 — Add/Edit Category Modal
* **Target Files:** `src/components/drawers/CategoryEditModal.tsx`, `src/components/categories/IconPickerGrid.tsx`, `src/components/categories/ColorSwatchPicker.tsx`
* **References:** [`UI_DESIGN_SPEC.md` §6 Screen 9](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L506-L550)
* **Implementation Steps:**
  1. Header with `Cancel`, `Edit Category` / `Add Category`, and `Save` buttons.
  2. Live 64×64pt circular preview badge updating dynamically in real time as the user selects icons and colors.
  3. Category Name input and Parent Category selector dropdown (allows reparenting).
  4. Curated 6-color palette picker: Muted Orange (`#FF9500`), Green (`#34C759`), Blue (`#007AFF`), Purple (`#AF52DE`), Teal (`#30B0C7`), Gray (`#8E8E93`).
  5. 1.5px single-line Lucide icon grid.
  6. Monthly budget cap input validating against parent category ceiling with Hare-Niemeyer remainder logic.
  7. Destructive `[ 🗑️ Delete Sub-Category ]` button in edit mode with confirmation modal.

---

## 2. Sprint Acceptance Checklist
- [ ] Switching between List View (Screen 7) and Spatial Tree View (Screen 8) works smoothly.
- [ ] SVG bezier spline connector lines render cleanly without overlapping or visual clipping.
- [ ] Selecting any node highlights the branch with System Blue (`#007AFF`) and opens the inspection drawer.
- [ ] Live icon preview updates instantly when picking different colors or Lucide icons.
- [ ] Adding/editing a category updates Dexie IndexedDB and triggers reactive rollups across the app.

---

## 3. Ready-to-Use Prompt for Next AI Chat Session

```text
You are an expert SVG, canvas visualization, and React tree architecture engineer executing Sprint 04 for AuraSpend.
Please implement Sprint 04 following the exact specifications in:
- @roadmap/SPRINT_04_CATEGORY_TAXONOMY_TREE.md
- @UI_DESIGN_SPEC.md (Screens 7, 8, 9)
- @NEXTJS_ARCHITECTURE_SPEC.md

Implement the Category Manager (2-Tier List), the interactive Spatial Tree Graph Canvas with SVG bezier orthogonal branches, the Liquid Glass Node Inspection Sheet, and the Add/Edit Category Modal with live icon preview and Hare-Niemeyer budget validation.
```
