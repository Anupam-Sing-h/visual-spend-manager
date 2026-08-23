# Sprint 07 — Serwist PWA Caching, Offline Hardening & 16-Screen QA Audit

**Sprint Goal:** Finalize the `@serwist/next` PWA service worker with RSC payload pre-caching, implement prompt-mode background updates, execute the complete 16-Screen Journey QA audit, certify Two-Material architecture compliance, and conduct 60fps performance profiling.

**Target References:**
- QA Framework: [`UI_VERIFICATION_CHECKLIST.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_VERIFICATION_CHECKLIST.md)
- Screen Specifications: [`UI_DESIGN_SPEC.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L174-L840)
- Technical Architecture: [`NEXTJS_ARCHITECTURE_SPEC.md`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L328-L400)

---

## 1. Stories & Ticket Breakdown

### Story 7.1: Serwist Service Worker & Offline PWA Engine
*Objective:* Configure high-performance caching for Next.js App Router static assets and client-side navigation payloads.

#### Ticket 7.1.1: Service Worker RSC Caching & Update Prompt Toast
* **Target Files:** `src/app/sw.ts`, `src/components/providers/PWAProvider.tsx`
* **References:** [`NEXTJS_ARCHITECTURE_SPEC.md` §7.2](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L357-L397)
* **Implementation Steps:**
  1. In `src/app/sw.ts`, configure `runtimeCaching` rule for Next.js data and RSC payloads (`.rsc` and `.txt` files) with `NetworkFirst` strategy (30-day max expiration).
  2. Set `skipWaiting: false` (Prompt Mode) to prevent mid-operation reloads while the user is typing an expense.
  3. Implement `PWAProvider.tsx` detecting service worker update events and prompting the user with a discreet Sonner toast: `"A new version of AuraSpend is available. [ Update Now ]"`.

---

### Story 7.2: Universal 16-Screen Journey & Flow Verification
*Objective:* Perform end-to-end audit across all 16 screen journeys in first-open sequence.

#### Ticket 7.2.1: Navigation Flow Audit
* **References:** [`UI_VERIFICATION_CHECKLIST.md` §3](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_VERIFICATION_CHECKLIST.md#L78-L260)
* **Verification Targets:**
  1. **Screen 1 (Month View) $\leftrightarrow$ Screen 2 (Week View):** Smooth segmented control pill toggle without layout shifts.
  2. **Screen 1 $\rightarrow$ Screen 3 (Day Detail):** Tapping date cell opens bottom sheet with 35% black dimmed scrim.
  3. **Screen 1/3 $\rightarrow$ Screen 4 $\rightarrow$ Screen 5 (Logging Flow):** 2-Tap fast-path logging commits in $<3\text{ seconds}$ and updates totals immediately.
  4. **Screen 1 $\rightarrow$ Screen 6 (Recurring Bill):** Tapping Aug 05 badge opens bill modal; `Mark as Paid` logs transaction to Dexie.
  5. **Screen 7 (Category List) $\leftrightarrow$ Screen 8 (Tree Graph) $\rightarrow$ Screen 9 (Modal):** Tree canvas pans smoothly, nodes select cleanly, and modal saves without budget drift.
  6. **Screen 10 (Reports) $\rightarrow$ Screen 11 (Donut) $\rightarrow$ Screen 13 (Ledger):** Donut segment selection drills down into sub-categories and deep-links directly into filtered ledger.
  7. **Screen 14 (Settings) $\rightarrow$ Screen 15 (Theme) / Screen 16 (Vault):** Sub-screens hide bottom tab bar cleanly and provide working `< Settings` back buttons.

---

### Story 7.3: Two-Material System & Tabular Numerals Audit
*Objective:* Certify that all visual elements strictly adhere to the Two-Material architecture and mathematical formatting rules.

#### Ticket 7.3.1: Material Boundary & Contrast Audit
* **References:** [`UI_VERIFICATION_CHECKLIST.md` §2](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_VERIFICATION_CHECKLIST.md#L36-L76)
* **Checklist Items:**
  - [ ] **M1. Zero Glass on Flat Content:** Verify screen backgrounds, cards, list rows, calendar cells, tree nodes, donut charts, and form fields are 100% solid flat surfaces.
  - [ ] **M2. Liquid Glass Restriction:** Verify glass blur and specular highlights exist ONLY on Tab Bar, FAB, and Bottom Sheets.
  - [ ] **T1. Tabular Figures:** Verify every currency display across all 16 screens has `tnum` enabled.
  - [ ] **E1. 44×44pt Touch Target:** Inspect bounding boxes on all buttons, date cells, keypad keys, and chips.
  - [ ] **C1. Single System Accent:** System Blue (`#007AFF` / `#0A84FF`) is the exclusive interactive highlight.

---

### Story 7.4: 60fps Mobile Performance & Offline Hardening
*Objective:* Profile rendering performance, enforce GPU layer isolation, and test offline resilience.

#### Ticket 7.4.1: Performance & PWA Audit
* **Implementation Steps:**
  1. Inspect CSS on all Liquid Glass surfaces for `transform: translateZ(0)` and `contain: paint`.
  2. In Chrome DevTools, open Network tab, toggle **Offline**, and reload the app.
  3. Verify that all 16 screens, charts, icons, and database operations execute flawlessly without network requests.
  4. Run Lighthouse audit: Target $\ge 95$ across Performance, Accessibility, Best Practices, and PWA.

---

## 2. Sprint Acceptance Checklist
- [ ] 100% offline functionality confirmed with Wi-Fi disconnected.
- [ ] All 16 screen templates from `UI_VERIFICATION_CHECKLIST.md` pass QA audit with zero defects.
- [ ] No layout shifts or frame drops during sheet gestures (maintains $\ge 58\text{ fps}$).
- [ ] Static build passes: `npm run build` completes with zero errors.

---

## 3. Ready-to-Use Prompt for Next AI Chat Session

```text
You are an expert QA, Performance, and PWA Service Worker engineer executing Sprint 07 for AuraSpend.
Please execute Sprint 07 following the exact specifications in:
- @roadmap/SPRINT_07_PWA_OFFLINE_QA_AUDIT.md
- @UI_VERIFICATION_CHECKLIST.md
- @NEXTJS_ARCHITECTURE_SPEC.md

Configure the Serwist service worker with Next.js RSC payload caching, implement the PWA update prompt toast, and perform a comprehensive 16-screen UI/UX verification and offline resilience audit against all acceptance criteria.
```
