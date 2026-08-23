# Sprint 01 — Core Foundation, Design Tokens & Liquid Glass Shell

**Status:** ✔ complete (see `reports/SPRINT_01_REPORT.md`)  
**Phase:** 1 · **Depends on:** nothing (project start) · **Tickets:** 7 · **Screens touched:** shell for all; refs 17–18

**Session context to load:** `@alpha/roadmap/00_MASTER_ROADMAP.md` (protocol §3) · `@alpha/PRD.md` · `@alpha/TECH_STACK.md` · `@alpha/DEVOPS.md` (§1–§5 activate with T01's repository creation) · `@design/UI_DESIGN_SPEC.md` (visual truth)  
**Stitch context:** Consume ONCE in T02 — `../../stitch/design_system/design_system.json` + `style_guidelines.md` (token source). Shell reference: `../../stitch/screens/f47e688c17474c46a4ac5d8e20f63748_auraspend_finance_app.html` · docs layout: `037b56e435214a29a9d45366943b627e_auraspend_v3_0_design_documentation.html`

### 🚀 Quick Launch (paste into a fresh AI chat)

```text
You are implementing Sprint 01 of AuraSpend v4.0-alpha.
Work order: @alpha/roadmap/SPRINT_01_CORE_FOUNDATION.md  (this file)
Priority: this file → @alpha/TECH_STACK.md (§4, §12, §17, §18) → @alpha/PRD.md
        → @alpha/DEVOPS.md (§1–§5 activate when T01 creates the repo)
        → @design/UI_DESIGN_SPEC.md
Stitch tokens: consume ONCE in T02 from ../../stitch/design_system/.
Preflight: repository initialized on main with planning-baseline commit
           (README, alpha/, design/, stitch/, archive/, .gitignore).
Record Gate G3 (hosting base path) in the sprint report.
Tickets strictly S01-T01 … T07. End with the Sprint Report (per-ticket evidence).
```

---

## Sprint Objective
Stand up a production-shaped Next.js 15 workspace whose persistent Liquid Glass shell, theme engine, and quality tooling are real and verified — so every later sprint plugs features into a stable, measured skeleton instead of scaffolding ad-hoc UI.

## Prerequisites
None. This sprint bootstraps the repository.

## Ticket Tracker
| ID | Ticket | Status |
| :--- | :--- | :--- |
| S01-T01 | Scaffold Next.js 15 workspace & engineering toolchain | ✔ |
| S01-T02 | Tailwind v4 CSS-first token system & 4-theme engine | ✔ |
| S01-T03 | Common primitives (ClientOnly, GlassCard, HairlineDivider, cn) | ✔ |
| S01-T04 | Persistent shell layout + LiquidGlassTabBar | ✔ |
| S01-T05 | FloatingActionButton with context-aware visibility | ✔ |
| S01-T06 | Provider layer (Theme / Storage stub / PWA stub) | ✔ |
| S01-T07 | Performance harness & CI gates | ✔ |

---

### S01-T01 — Scaffold Next.js 15 Workspace & Engineering Toolchain
- **Depends on:** —
- **Objective:** A clean `aura-spend` repository that builds, typechecks, lints, tests, and enforces budgets from minute zero.
- **Spec:** TECH §11 directory tree · §21 init commands · PRD §0 authority rules.
- **Invariants touched:** I05, I12, I14 (foundation), G3 decision needed here.
- **Deliverables:** repo root per TECH §11 (`next.config.ts`, `tsconfig.json`, `vitest.config.ts`, `playwright.config.ts`, `package.json`, empty route placeholders), `.github` or npm-script CI pipeline, README run instructions.
- **Verification:**
  - [ ] Scaffolded via `create-next-app … --import-alias "@/*"` (TECH §21); alias resolves in a sample import.
  - [ ] `output: 'export'` present in `next.config.ts`; `npm run build` emits static `out/`.
  - [ ] `npm run typecheck && npm run lint && npm test` scripts exist and pass on the empty app.
  - [ ] Playwright opens `/` headless without error (smoke spec committed).
  - [ ] **Gate G3 recorded:** hosting base path decision documented in sprint report (+ADR row if non-default).

### S01-T02 — Tailwind v4 CSS-First Token System & 4-Theme Engine
- **Depends on:** S01-T01
- **Objective:** All four curated palettes switchable at runtime via `data-theme` with zero flash-of-wrong-theme.
- **Spec:** TECH §12 (exact snippet shape) · PRD §11 palettes · `design/UI_DESIGN_SPEC.md` token values.
- **Invariants touched:** I18, I16, I07.
- **Deliverables:** `src/app/globals.css` (`@theme inline` mapping, aurora-sage/twilight-slate/frost-light/oled-black blocks, `.tabular`, `.safe-bottom`, reduced-transparency handling), inline pre-paint theme bootstrap in root layout, `ThemeProvider` persistence hook draft.
- **Verification:**
  - [ ] No `tailwind.config.ts` exists anywhere (v4 CSS-first only).
  - [ ] Manually toggling `document.documentElement.dataset.theme` repaints all four palettes correctly (screenshot evidence).
  - [ ] Hard refresh preserves last-selected theme with no default-flash (throttled screenshot or recording).
  - [ ] `.tabular` utility renders aligned decimals in a scratch page (kept as visual fixture test).

### S01-T03 — Common Primitives
- **Depends on:** S01-T02
- **Objective:** The five reusable building blocks every later screen composes from.
- **Spec:** TECH §11 `components/common`, `utils/cn.ts`; PRD §11 material rules.
- **Invariants touched:** I18, I19, I06.
- **Deliverables:** `ClientOnly`, `GlassCard`, `GlassButton`, `HairlineDivider`, `lib/cn.ts`; component tests.
- **Verification:**
  - [ ] `ClientOnly` renders nothing during SSR/prerender pass (build log shows no window access) and children post-mount.
  - [ ] `GlassCard` carries GPU-isolation styles (`translateZ(0)`/`contain: paint`) and ≤2 stacked backdrop layers — verified by computed-style unit test.
  - [ ] `HairlineDivider` uses theme hairline token at exactly 1px (computed style assertion).
  - [ ] RTL tests green; axe scan of primitives page: zero critical violations.

### S01-T04 — Persistent Shell Layout + LiquidGlassTabBar
- **Depends on:** S01-T03
- **Objective:** The 4-tab iOS-grade navigation shell that never unmounts across route changes.
- **Spec:** PRD §5 navigation rules · Screen 17 reference · TECH §11 `(shell)/layout.tsx`.
- **Invariants touched:** I14, I18, I19, NFR 8.4.
- **Deliverables:** `(shell)/layout.tsx`, `components/navigation/LiquidGlassTabBar.tsx`, four placeholder routes (calendar home, ledger, categories, reports, settings).
- **Verification:**
  - [ ] Tab switch completes <100 ms perceived with zero unmount flicker (React DevTools profile or Playwright trace evidence).
  - [ ] TabBar is the ONLY blurred surface on placeholder pages (Two-Material audit #1 pass).
  - [ ] Active-tab indicator animates via transform only; tabs have `role="tablist"` semantics + visible focus rings.
  - [ ] All touch targets ≥44×44pt (layout inspection).

### S01-T05 — FloatingActionButton (FAB)
- **Depends on:** S01-T04
- **Objective:** Context-aware glass FAB that appears only on Calendar-context routes and springs on press.
- **Spec:** Screens 1/2/3 FAB behavior · PRD §5 nav rules ("Calendar contexts only").
- **Invariants touched:** I18, I19, I17 (motion respects prefers-reduced-motion).
- **Deliverables:** `components/navigation/FloatingActionButton.tsx` + visibility logic keyed off route/store.
- **Verification:**
  - [ ] Visible on calendar routes; hidden on reports/settings/ledger (component test with route mocks).
  - [ ] Press spring (scale ~0.97) plays; suppressed under `prefers-reduced-motion`.
  - [ ] ≥56pt hit area incl. safe-area offset above tab bar; GPU-isolated.

### S01-T06 — Provider Layer (Theme / Storage Stub / PWA Stub)
- **Depends on:** S01-T03
- **Objective:** Dependency-injection spine so feature sprints never wire their own context plumbing.
- **Spec:** TECH §11 `components/providers/*`; repository contract §7 (stub implements interface, returns empty fixtures).
- **Invariants touched:** I10 (from day one: components consume context, not db), I06.
- **Deliverables:** `StorageProvider` (context exposing `IExpenseRepository`), `StubRepository` (in-memory), `PWAProvider` skeleton (no SW yet), Zustand stores `useAppStore`/`useThemeStore` initialized.
- **Verification:**
  - [ ] A scratch consumer component reads settings through provider — proves seam works without dexie installed usage.
  - [ ] Swapping `StubRepository`→(future) real one requires zero component changes (interface-typed injection demonstrated).
  - [ ] Stores expose fine-grained selectors; test asserts selector-level re-render isolation.

### S01-T07 — Performance Harness & CI Gates
- **Depends on:** S01-T01
- **Objective:** Every future ticket is automatically measured against PRD budgets.
- **Spec:** TECH §18 budgets · §17 CI pipeline order · PRD §8.1.
- **Invariants touched:** I22, I21 (enforcement side).
- **Deliverables:** size-limit config with calendar-route ≤180KB / incremental ≤40KB / ≤20KB thresholds; bundle-analyzer script; CI workflow running typecheck→lint→test→build+size; artifact upload.
- **Verification:**
  - [ ] Deliberately importing a heavy fixture pushes build over threshold → CI fails (negative test, then removed).
  - [ ] Green pipeline produces analyzer report artifact.
  - [ ] Budget numbers match PRD §8.1 exactly (reviewer diff).

## Sprint Exit Criteria
All tickets ✔ · full suite green · CI pipeline green end-to-end · G3 recorded · sprint report filed.
