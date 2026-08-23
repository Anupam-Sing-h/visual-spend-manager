# Sprint 01 — Core Foundation, Design System Tokens & Liquid Glass Architecture

**Sprint Goal:** Scaffold the Next.js 15 + React 19 + TypeScript codebase, establish static export & Serwist PWA configuration, build the complete multi-theme Two-Material design system (CSS variables & Liquid Glass tokens), and implement the global layout shell with persistent navigation tabs.

**Target Screens & Assets:**
- Global Navigation Bar & FAB: Present across Screens 1, 2, 7, 8, 10, 11, 12, 14
- Design System Specs: [`stitch/design_system/style_guidelines.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/design_system/style_guidelines.md), [`stitch/design_system/design_system.json`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/design_system/design_system.json)
- Architecture Specs: [`NEXTJS_ARCHITECTURE_SPEC.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L70-L155), [`UI_DESIGN_SPEC.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L37-L130)

---

## 1. Stories & Ticket Breakdown

### Story 1.1: Project Scaffolding & Next.js 15 PWA Setup
*Objective:* Initialize the Next.js 15 project with React 19, TypeScript strict mode, Tailwind CSS v4, and Serwist PWA integration enforcing static SPA export.

#### Ticket 1.1.1: Next.js 15 Scaffolding & Dependencies
* **Target Files:** `package.json`, `tsconfig.json`, `.eslintrc.json`, `next.config.ts`
* **References:** [`NEXTJS_ARCHITECTURE_SPEC.md` §2 & §12](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L70-L105)
* **Implementation Steps:**
  1. Initialize Next.js 15 with App Router in `src/` directory.
  2. Install core runtime dependencies:
     ```bash
     npm install dexie dexie-react-hooks zustand valibot currency.js uuid date-fns @serwist/next @serwist/sw clsx tailwind-merge vaul lucide-react framer-motion sonner recharts jspdf jspdf-autotable papaparse @supabase/supabase-js @supabase/ssr
     ```
  3. Install dev dependencies: `npm install -D @types/uuid @types/papaparse serwist typescript @types/react @types/node tailwindcss postcss`.
  4. In `next.config.ts`, configure `@serwist/next` with `output: 'export'` for Phase 1 static SPA compilation and optimize package imports for `lucide-react`, `date-fns`, `recharts`, and `framer-motion`.

#### Ticket 1.1.2: PWA Web App Manifest & Service Worker Setup
* **Target Files:** `src/app/manifest.ts`, `src/app/sw.ts`
* **References:** [`NEXTJS_ARCHITECTURE_SPEC.md` §7](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L328-L400)
* **Implementation Steps:**
  1. Implement `src/app/manifest.ts` returning Web App Manifest metadata (name: "AuraSpend", `display: 'standalone'`, background: `#0F1412`, theme: `#007AFF`, maskable icons).
  2. Implement `src/app/sw.ts` initializing Serwist with runtime caching for Next.js RSC/.txt payloads and standard assets (`clientsClaim: true`, `navigationPreload: true`).

---

### Story 1.2: Two-Material Design Token System & Multi-Theme Engine
*Objective:* Implement the Two-Material architecture (Flat Data Layer vs. Liquid Glass Control Layer) across the 4 curated theme palettes.

#### Ticket 1.2.1: Multi-Theme CSS Variables & Tailwind Integration
* **Target Files:** `src/app/globals.css`, `tailwind.config.ts`
* **References:** [`UI_DESIGN_SPEC.md` §2 & §3](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L37-L102), [`NEXTJS_ARCHITECTURE_SPEC.md` §10](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L563-L648)
* **Implementation Steps:**
  1. In `src/app/globals.css`, define `:root` tokens for all 4 themes:
     - `aurora-sage` (Default Zen dark `#0F1412` with emerald mesh)
     - `twilight-slate` (Deep luxury navy `#0B0F19`)
     - `frost-light` (Daylight gray `#F2F2F7` and solid white `#FFFFFF` cards)
     - `oled-black` (Pure `#000000` with high-contrast `#FFFFFF`)
  2. Define CSS classes for `.liquid-glass`:
     ```css
     .liquid-glass {
       background: var(--glass-surface);
       backdrop-filter: blur(var(--glass-blur, 20px)) saturate(var(--glass-saturation, 180%));
       -webkit-backdrop-filter: blur(var(--glass-blur, 20px)) saturate(var(--glass-saturation, 180%));
       border-top: 1px solid rgba(255, 255, 255, 0.4);
       border-bottom: 0.5px solid rgba(0, 0, 0, 0.1);
       box-shadow: 0 8px 32px rgba(0, 0, 0, 0.08);
       transform: translateZ(0); /* GPU Layer Isolation */
       contain: paint;
     }
     ```
  3. Define `.flat-card` for 100% solid, non-transparent surfaces with 1px hairlines.

#### Ticket 1.2.2: Theme Store & ThemeProvider
* **Target Files:** `src/stores/useThemeStore.ts`, `src/components/providers/ThemeProvider.tsx`
* **Implementation Steps:**
  1. Create Zustand store `useThemeStore` persisting active theme, accent color, and `reduceTransparency` preference.
  2. Implement `ThemeProvider` component applying `data-theme` attribute to `<html>` and managing system appearance match.

---

### Story 1.3: Core UI Primitives & Liquid Glass Control Components
*Objective:* Build reusable, accessible UI primitives matching Apple Human Interface Guidelines and the Two-Material architecture.

#### Ticket 1.3.1: Glass & Flat Primitives
* **Target Files:** `src/components/common/GlassCard.tsx`, `src/components/common/FlatCard.tsx`, `src/components/common/HairlineDivider.tsx`, `src/components/common/SegmentedControl.tsx`, `src/components/common/StatusPill.tsx`
* **Implementation Steps:**
  1. `FlatCard`: Solid surface container with `14px` border-radius and `1px` border (`#E5E5EA` / `#38383A`). Zero glass or blur.
  2. `HairlineDivider`: `1px` crisp hairline separator.
  3. `SegmentedControl`: Apple iOS-style sliding pill toggle with smooth Framer Motion spring physics.
  4. `StatusPill`: Budget status indicator supporting Mint Green (`<$60`), Pale Amber (`$60–$150`), Pale Coral (`>$150`).

#### Ticket 1.3.2: Liquid Glass Tab Bar & Floating Action Button (FAB)
* **Target Files:** `src/components/navigation/LiquidGlassTabBar.tsx`, `src/components/navigation/FloatingActionButton.tsx`
* **References:** [`UI_DESIGN_SPEC.md` §6 Screen 1](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L180-L226)
* **Implementation Steps:**
  1. Implement `LiquidGlassTabBar`: Fixed bottom 4-tab navigation (`Calendar`, `Categories`, `Reports`, `Settings`) with 1.5px single-line Lucide stroke icons, active accent blue `#007AFF` state, and specular top highlight.
  2. Implement `FloatingActionButton`: 56×56pt circular button anchored bottom-right with translucent accent fill, specular light-catching rim, and white `+` icon.
  3. Ensure `44×44pt` minimum touch bounding box and GPU layer isolation (`transform: translateZ(0)`).

---

### Story 1.4: App Layout Shell & Root Setup
*Objective:* Construct the root HTML shell, font declarations (tabular numbers `tnum`), and persistent tab layout.

#### Ticket 1.4.1: Root Layout & Persistent Shell
* **Target Files:** `src/app/layout.tsx`, `src/app/(shell)/layout.tsx`, `src/components/providers/ClientOnly.tsx`
* **References:** [`NEXTJS_ARCHITECTURE_SPEC.md` §8 & §9](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L433-L560)
* **Implementation Steps:**
  1. In `src/app/layout.tsx`, import Inter / SF Pro font with `font-variant-numeric: tabular-nums` enabled globally on numbers.
  2. Configure `sonner` Toaster with glassmorphic styling.
  3. Implement `src/app/(shell)/layout.tsx` hosting the persistent `LiquidGlassTabBar` and `FloatingActionButton` with zero route flickers.

---

## 2. Sprint Acceptance & Verification Checklist
- [ ] `npm run build` passes cleanly with `output: 'export'` static compilation.
- [ ] Multi-theme switching works instantly across `aurora-sage`, `twilight-slate`, `frost-light`, and `oled-black`.
- [ ] Material boundary verified: Flat cards have 0% blur/transparency; Tab bar has 20px blur and specular rim.
- [ ] All interactive touch targets meet or exceed 44×44pt.
- [ ] DevTools Lighthouse score for PWA / Best Practices $\ge 95$.

---

## 3. Ready-to-Use Prompt for Next AI Chat Session

```text
You are an expert Next.js 15, React 19, and Tailwind CSS engineer executing Sprint 01 for AuraSpend.
Please implement Sprint 01 following the exact specifications in:
- @roadmap/SPRINT_01_CORE_FOUNDATION.md
- @NEXTJS_ARCHITECTURE_SPEC.md
- @UI_DESIGN_SPEC.md

Execute all tickets in Story 1.1, 1.2, 1.3, and 1.4 step-by-step. Ensure 'output: export' is enforced in next.config.ts, all CSS tokens for the 4 themes are defined in globals.css, the Two-Material architecture is strictly maintained, and the persistent shell layout is created.
```
