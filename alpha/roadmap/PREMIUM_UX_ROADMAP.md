# AuraSpend — Premium UX Roadmap (Proposal)

**Status (2026-10-19):** P0/P1 complete; **P2 ✅ DONE and squash-merged to `main` in PR #8 (`6a0ac09`)**, including repairs and the monthly-budget/uncapped-spending extension. P3 remains decision-gated. Final PR CI on `fa3d715` is green (120 files / 1104 tests, 14-page manifest, four size gates, 72 successful e2e outcomes with one retry). Separate post-merge main CI `39171010894` also passed quality, 120 files / 1104 tests, build/manifest and size; main e2e was skipped. Issue #5 remains open for attribution stability; its old ~49.5/40KB main-red measurement is historical, not current merged-main evidence. → REDIRECTED (owner 2026-10-22): #5 local amendment `2bf70ef` passes all four corrected size gates; owner manual browser acceptance and prior #21 regression acceptance remain pending. → SHIPPED (owner 2026-10-30): #5 Reports, Ledger filtering, offline saving, reload persistence and connection-switching checks passed by owner report on the existing export; all four size gates pass at `7006814`, while automated browser checks and main integration remain pending. → SHIPPED (owner 2026-10-31): the accepted post-P2 stack is merged through PR #29 as `533e444` with passing PR CI, while a separate currency-gate Retry failure leaves post-merge main CI red.
**Baseline:** `feat/rc6-header-unification` @ `42f5a98` (2026-09-29). All gates green: 792 unit tests, 28 e2e, size-limit 4/4.
**Scope:** UI, colour palette, lightweight motion, interaction, first run and PWA polish. The goal is an app that feels worth paying for.
**Evidence:** 20 screenshots of the current static export (390×844 @2x in all 4 themes, plus 1280×800 desktop), a code audit (tokens, motion, interactions, states, PWA), `PRD.md`, `TECH_STACK.md` §4/§13/§18, `UI_DESIGN_SPEC.md`. Every contrast ratio quoted here was computed (WCAG 2.x formula). Screenshots are kept outside the repo in `%TEMP%\aura-ux-shots\`; `NN` below refers to `NN-*.png`.

On approval, each phase becomes a `SPRINT_*`-style work order with the full ticket anatomy from `00_MASTER_ROADMAP.md` §4.1 (Deliverables, Invariants, Verification).

---

## 1. Summary

AuraSpend already has premium foundations: 2-tap logging, a calendar heatmap, Liquid Glass chrome and privacy by design. The main thing holding it back is trust leaks rather than missing features. The accent colours are unreadable, an expense can silently land on the wrong day, the projection jumps, and a privacy label is inaccurate. On top of that, the motion layer doesn't yet answer the user's actions.

| Phase | Goal | Size (rough) | JS budget impact (estimate) |
| --- | --- | --- | --- |
| **P0 Trust & consistency** | Nothing on screen is wrong, unreadable or inconsistent | ~3–4 dev days · 14 tickets | ≈ +1 KB calendar |
| **P1 Signature moments** | One colour/type/motion system, plus memorable first run, logging and month view | ~7–8 dev days · 12 tickets | ≈ +4–6 KB calendar (onboarding lazy-loaded) |
| **P2 Interaction depth** | Gestures, shortcuts, richer charts, tree and ledger | ~5 dev days · 11 tickets | ≈ +2–3 KB (ledger has only 4.9 KB left) |
| **P3 Premium features** | What people pay for: desktop hub, recaps, year view, themes, app lock | decision-gated · 7 items | own lazy chunks |

P0 comes first. Adding animation on top of broken trust signals would make the product look cheaper, not better.

## 2. What already works (keep)

- 2-tap Quick-Log with a large, clear amount (06); one `SheetShell` for every drawer.
- Liquid Glass tab bar with a sliding active pill; persistent shell (no tab flicker).
- The heatmap concept, bill dots, fitted day totals (`formatDayTotal`).
- Live mini-UI theme cards, reduced-transparency setting, delete-with-undo, AES-GCM backups, backup-nudge banners.
- CI-enforced budgets and tests, so polish can land without regressions.

## 3. Findings

| # | Finding | Evidence | Why it matters |
| --- | --- | --- | --- |
| F1 | Default Emerald accent fails contrast. White on `#10B981` = **2.54:1**; emerald text on white 2.54:1, on canvas 2.27:1 (AA text needs 4.5:1). Cyan 2.43:1, Amber 2.15:1 on white. | `globals.css:274-284`; Month/Week pill, "Add Expense for this Day", FAB icon, every accent link | Legibility; PRD §8.4. The contrast test hard-codes `#007AFF` for every theme (`theme-contrast.test.ts:25-49`), so CI cannot catch this. |
| F2 | Secondary text `#8E8E93` = 3.26:1 on cards, 2.92:1 on canvas; the test only asks for 3:1. | `theme-contrast.test.ts:93-105` | Labels and captions are hard to read; PRD requires 4.5:1 for text. |
| F3 | Quick-Log silently reuses the last opened day. The FAB passes no date, so `prefillDate ?? activeDate ?? today` picks the old day. | `QuickLogDrawer.tsx:74`; 06/07: after viewing Sep 15, ₹450 was saved to Sep 15, not today | Money logged on the wrong date, unnoticed. |
| F4 | No confirmation or Undo after a Quick-Log save. | 07; `QuickLogDrawer.tsx` has no toast | Users can't tell a save happened when the day is off-screen. |
| F5 | KPI follows the selected day. After viewing Sep 15 it shows "16d left" and Projected EOM ₹1,61,936 instead of "2d left" and ₹83,294. | 03 vs 07 | Headline number doubles for no visible reason. Check against FR-CAL-05. |
| F6 | Vault card says "100% Client-Side · Fully Encrypted", but only backup snapshots are encrypted; the storage layer has no encryption. | `settings/page.tsx:148`; AES-GCM exists only in `cryptoVault.ts` | Inaccurate privacy claim in a paid privacy product. |
| F7 | Over-budget states shout but don't inform: "100%" chip at ₹80,518 of ₹80,000, "Daily Allowance ₹0.00/day", five coral elements on one card, "678% OF BUDGET". | 02, 03, 08 | "Calm" is the brand promise (PRD §1.1). |
| F8 | Heat bands are nearly indistinguishable: band 1 vs card 1.09:1, band 2 vs band 1 1.03:1. Green vs coral is the only over-budget cue. | heat tokens in `globals.css`; 02 | The core "velocity at a glance" pillar is hard to read, and fails for red-green colour-blind users. |
| F9 | Without a budget the heatmap stays neutral forever, and first run never asks for one. The first screen is a blank grid of 31 em-dashes with no CTA besides the FAB. | `heatBands.ts:44-59`; 01 | New users never see the signature feature. FR-X-02 requires illustrated empty states with a CTA. |
| F10 | Dark themes colour all secondary text saturated green (`#86EFAC`, Aurora Sage) or blue (`#93C5FD`, Twilight). | 18, 19 | Green reads as "under budget" and clashes with coral. |
| F11 | Theme previews don't match the themes. The Aurora Sage preview is light but the theme is dark, and previews ignore the chosen accent. | 15 vs 19 | The picker misrepresents the result. |
| F12 | Emoji in production UI (💡, 🌿). | `TrendsSection.tsx:262-267`, `WeekStrip.tsx:96` | UI_DESIGN_SPEC §4.2 forbids emoji. |
| F13 | The FAB covers amounts at rest on Reports and Categories. On desktop the grid runs under the tab bar and FAB, with 170 px cells. | 10–12, 20 | Hidden data; desktop feels unfinished. |
| F14 | Browser/status-bar colour is fixed `#007AFF` for every theme. Manifest `background_color` is dark `#0F1412` while the default theme is light. No iOS splash images or manifest screenshots. | `layout.tsx` viewport; `manifest.ts` | Blue bar and dark flash on a light app make it feel like a web page, not an app. |
| F15 | Two React #418 hydration errors on first boot. | capture console | Possible first-paint flicker on the first impression; I07. |
| F16 | Motion has no tokens: four spring configs for similar interactions (FAB 500/28, GlassButton 500/30, tab pill 500/38, segmented pills 350/28), a tween for tree nodes, a duplicated segmented pill in `TrendsSection`. Charts have no entrance motion; amounts change without transition. | code audit | Inconsistency reads as low quality. |
| F17 | Haptics are wired only to the keypad and Quick-Log. TECH_STACK §13 also lists "bill paid" and "destructive confirm". There is no tactile channel on iOS at all. | `useHapticFeedback.ts`; TECH_STACK:711 | Spec gap, and iPhone is the primary target. |
| F18 | Ledger rows repeat the category as title and subtitle, show ISO dates, use an ASCII hyphen as minus ("−" elsewhere), have no icon badge, and use native `<select>` and date inputs. | 13; `DayTimeline.tsx:48,128` | Breaks the row-anatomy rule (UI_DESIGN_SPEC §7 rule 4); looks generic. |
| F19 | Quick-Log chips are uppercase and truncated ("RESTAURAN…"); Restaurants and Groceries share one icon. | 06 | The most-used control is the least legible. |
| F20 | The Emerald accent is also the "under budget" green, so the today ring, CTAs and good-budget cells all use one colour. | 02 | Ambiguity between "interactive" and "good". |

## 4. Design direction: calm, tactile, precise

1. **Calm by default, loud only when it matters.** Neutral surfaces, one accent, budget colour only on budget state, one alarm per card.
2. **Every action answers back.** Press response under 100 ms; every save visibly lands and can be undone.
3. **Numbers are the hero.** Quiet currency symbols and decimals, tabular digits, and values that roll rather than jump.

## 5. Colour system v2

### 5.1 Accent roles

Replace the single `--accent-primary` with four roles, defined per theme × accent:

- `--accent`: fills (primary buttons, today disc, FAB).
- `--accent-ink`: accent text and icons on surfaces.
- `--on-accent`: text and icons on fills.
- `--accent-soft`: selected backgrounds.

| Accent | Light (Frost): fill / ink · on-fill | Dark (OLED, Twilight, Sage): fill · ink · on-fill |
| --- | --- | --- |
| Emerald | `#047857` · white 5.48:1 (ink on canvas 4.91:1) | `#10B981` · ink `#34D399` (≥ 8.29:1 on cards) · `#022C22` 5.97:1 |
| Violet | `#6D28D9` · white 7.10:1 (canvas 6.37:1) | `#A78BFA` · ink same (≥ 5.86:1) · `#2E1065` 5.60:1 |
| Cyan | `#0E7490` · white 5.36:1 (canvas 4.80:1) | `#22D3EE` · ink same (≥ 8.82:1) · `#083344` 7.41:1 |
| Amber | fill `#B45309` · white 5.02:1; ink `#92400E` (canvas 6.35:1) | `#FBBF24` · ink same (≥ 9.55:1) · `#451A03` 8.97:1 |

All fills are ≥ 4.5:1 against their canvas (non-text needs 3:1). A brighter alternative for light themes is to keep `#10B981` fills with `#022C22` text (5.97:1, a Wise-style look); see D1.

### 5.2 Neutrals (tinted, readable)

| Theme | Secondary text now | Proposed |
| --- | --- | --- |
| Frost Light | `#8E8E93` (3.26:1 card / 2.92:1 canvas) | `#6C6C70` (5.23 / 4.69) |
| Aurora Sage | `#86EFAC` (semantic-looking green) | `#A3B5AB` sage grey (7.41 / 8.64) |
| Twilight Slate | `#93C5FD` | `#A0AEC4` slate grey (7.58 / 8.52) |
| OLED Black | `#8E8E93` | `#98989F` (6.54 / 7.33) |

The secondary-text test threshold rises from 3:1 to 4.5:1.

### 5.3 Budget semantics (light themes)

| Role | Now | Proposed |
| --- | --- | --- |
| Over, text on pill | `#D32F2F` on `#FFEBEE` = 4.36:1 | `#B42318` on `#FDECEC` = 5.76:1 |
| Near (amber text) | `#F57F17` on white = 2.65:1 | `#A15C07` = 5.19:1 (4.73:1 on pill `#FFF4D6`) |
| Under (mint text) | `#2E7D32` = 5.13:1 | keep |

### 5.4 Heat ramp v2 (Frost Light, on the white card)

| Band | Now (step vs previous) | Proposed | Step vs previous |
| --- | --- | --- | --- |
| 1 (≤ 25% D) | `#F0F7F1` (1.09 vs card) | `#E9F6EE` | 1.11 |
| 2 (≤ 50% D) | `#E8F5E9` (1.03) | `#C9ECD7` | 1.15 |
| 3 (≤ 100% D) | `#FFF8E1` (1.06) | `#F3CF7D` | 1.17 |
| Over | `#FFEBEE` (1.08) | `#F3ABA3` + 1.5 px inset border `#D64545` | 1.26 |

- **Readability:** luminance falls monotonically, so the ramp also reads in greyscale. The inset border is a non-colour over-budget cue, flat and inside the cell (I18).
- **Text:** day totals stay ≥ 9:1 on every band.
- **Dark themes:** same structure, as opacity steps over the card, tuned by the same automated step test.
- **Status:** values finalised in P1-03 with zero tuning needed — all four v2 ramps clear the raised ≥1.1:1 step bar, monotonic luminance and ≥4.5:1 totals (contrast suite 60/60); greyscale e2e artifacts in `qa-evidence/greyscale/` (gitignored).

### 5.5 Data-viz palette, wide gamut, browser chrome

- **Data-viz palette:** charts currently use unrelated saturated hues (Shopping's hot pink dominates the donut; velocity bars use the old system blue and orange). Proposed: 8 categorical hues at equal OKLCH lightness and chroma, so no hue dominates, with non-selected segments dimmed.
- **Wide gamut:** author tokens in OKLCH with sRGB hex fallbacks, and add a `@media (color-gamut: p3)` boost for accent, heat and chart hues on iPhone displays. This costs no JS.
- **Browser chrome:**
  - Per-theme `theme-color` (the canvas colour), set in the pre-paint bootstrap and by `ThemeProvider`.
  - Manifest `background_color` `#F2F2F7`.

## 6. Typography and money display

- **`<Money>` component:**
  - Built on `Intl.NumberFormat.formatToParts` (native, no dependency).
  - Symbol at 0.8em in the secondary colour, integer part in primary weight, decimals at 0.75em secondary.
  - `.00` hidden in summaries (`precision="auto"`), always shown in the ledger and drawers (`"exact"`).
  - True minus `−` (U+2212) everywhere; the aria-label always carries the exact amount.
  - Display-only over integer cents (I01), tabular (I16).
- **Type scale:** replace hard-coded `text-[11px]`, `[12px]` and `[48px]` with tokens. Add `text-display` (34/40 semibold) for hero money and `text-caption` (12/16). Keep the 3-sizes-per-screen rule.
- **Font (D3):** keep SF on Apple devices. Place a self-hosted Inter subset after `-apple-system` in the stack, so only non-Apple devices download it; precache it for offline. Measure the file size before deciding.
- **Chips and labels:** sentence case, two lines allowed, never truncated.

## 7. Motion system

### 7.1 Tokens (single source: CSS custom properties + `lib/motion.ts`)

| Token | Value | Use |
| --- | --- | --- |
| `--dur-press` | 90 ms | press and release |
| `--dur-quick` | 160 ms | fades, small moves, exits |
| `--dur-base` | 240 ms | month slide, cell receive, sheet content |
| `--dur-slow` | 360 ms | hero reveals, progress fills |
| `--ease-out` | `cubic-bezier(0.2, 0, 0, 1)` | enters |
| `--ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | exits |
| `--ease-spring` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | CSS spring stand-in (release, rotate cues) |
| `spring.press` | stiffness 500, damping 30 | `motion` whileTap |
| `spring.pill` | stiffness 400, damping 34 | `layoutId` pills |

**Rules:**
- Animate only transform and opacity (including individual `scale`, `rotate` and `translate`).
- Exits run at about 70% of the enter duration.
- List stagger is at most 30 ms per item, capped at 8 items.
- One hero animation per screen at a time.
- Reduced motion means an opacity change of 100 ms or less, or nothing.
- Screen readers get final values only.

**Where each technique applies:**
- CSS first: `@starting-style`, transitions, and the closing-state pattern already used for Categories search.
- `motion` only for `layoutId` and drag.
- View Transitions API for month and segment changes, as progressive enhancement with no bundle cost.

### 7.2 Signature moments

| Moment | Spec | Reduced motion |
| --- | --- | --- |
| Log → land | Chip tap → sheet closes → target cell scales 1→1.06→1 (240 ms spring) while its tint crossfades to the new band and the total rolls; toast with date and Undo; commit haptic | Instant update + toast |
| Rolling numbers | KPI, report heroes and category totals interpolate integer cents over 320 ms ease-out; tabular digits so the width never jitters | Instant |
| Month change | Grid slides ±16 px and fades in the swipe/chevron direction (160 ms out, 240 ms in); month label cross-slides | 100 ms crossfade |
| Heatmap bloom | First paint of a month only: tints fade in on a diagonal stagger ((row + col) × 12 ms, ≤ 400 ms total) | None |
| Today | Filled accent disc behind the day number (Apple Calendar pattern) instead of a ring that competes with tints; 240 ms scale-in | Static |
| First log | Empty-state card fades out; the cell gets a one-time ring burst (600 ms CSS keyframe); no confetti | Static |
| Invalid amount | 3-cycle ±4 px shake (240 ms) + error haptic | Colour change only |

---

## 8. Roadmap

### P0 — Trust and consistency ✅ DONE (merged `main` as `8f50d8c`, PR #4; full gate green at merge: typecheck/lint, 92 files / 847 tests, build, size 4/4, e2e 32/32)

- **P0-00 · Record decisions.** Update PRD (additive amendments), TECH_STACK §23 and UI_DESIGN_SPEC §3/§7 with the answers to §10. *Verify:* docs reviewed; no code.
- **P0-01 · Accent roles and an honest contrast test** (F1, F20).
  - *What:* §5.1 roles and values; migrate `text-accent` and `bg-accent text-white` usages; the FAB icon uses `--on-accent`. Rewrite `theme-contrast.test.ts` to read the real tokens from `globals.css` and iterate 4 themes × 4 accents.
  - *Verify:* the new test fails on today's values and passes after; text ≥ 4.5:1, fills ≥ 3:1 against the canvas.
- **P0-02 · Readable neutrals and budget semantics** (F2, F10). §5.2 and §5.3 values; secondary threshold raised to 4.5:1. *Verify:* contrast test; Aurora Sage and Twilight labels become grey.
- **P0-03 · Quick-Log date safety and a save toast with Undo** (F3, F4).
  - *What:* the FAB, manifest shortcut and keyboard entry always open on today; only day contexts pass a date. The date pill switches to `--accent-soft` with "Not today" when the date isn't today. After a save, show a toast like "₹450 · Restaurants · Tue 15 Sep — Undo" (5 s, same tombstone-restore as FR-LOG-05). No extra taps (I15).
  - *Verify:* unit tests for date resolution; e2e: open a past day → close → FAB shows today; save → toast → Undo removes the row; the 2-tap e2e is unchanged.
- **P0-04 · KPI always "as of today"** (F5, D6). Days left, projection and allowance come from today for the current month (final values for past months), independent of the selected day. *Verify:* `KpiCard` tests with a past `activeDate`.
- **P0-05 · Calm, specific over-budget language** (F7).
  - *What:*
    - Chip shows "₹518 over" or "₹12,400 left" instead of a rounded percentage.
    - Allowance row reads "Over by ₹518 · 2 days left".
    - One coral element per card (chip and bar); figures stay in the primary colour.
    - Category cards read "₹46,274 over" instead of "678% OF BUDGET".
  - *Verify:* under/near/over component tests.
- **P0-06 · Accurate privacy copy** (F6). Vault card reads "Stored only on this device · Backups encrypted (AES-256)"; audit other absolute claims. *Verify:* no "Fully Encrypted" left in `src`.
- **P0-07 · No emoji in the UI** (F12). 💡 becomes lucide `Lightbulb`, 🌿 becomes `Leaf` (1.5 px stroke, aria-hidden). *Verify:* no emoji in `src/components`; `WeekView.test.tsx` updated.
- **P0-08 · Truthful theme previews** (F11). Preview cards render with the real tokens (`data-theme`/`data-accent` scoped to each card); align the Aurora Sage description with the dark palette. *Verify:* a test asserts each preview's canvas equals its theme token.
- **P0-09 · Content clearance** (F13). One shared bottom inset (tab bar + FAB + safe area) on every scroll container. *Verify:* e2e scrolls each tab to the end and asserts the last row ends above the FAB.
- **P0-10 · Browser chrome and launch colours** (F14). Per-theme `theme-color`; manifest background `#F2F2F7`. *Verify:* e2e reads `meta[name=theme-color]` after each palette switch.
- **P0-11 · First-boot hydration errors** (F15). Find and fix the two #418 mismatches (likely locale or date output, I07). *Verify:* first-run e2e with a console listener reports zero errors.
- **P0-12 · Haptics at the specified trigger points** (F17). Wire tier 1 to "bill paid" and "destructive confirm", plus a tap on FAB press. *Verify:* unit tests with a `vibrate` spy; no-op where unsupported (I17).
- **P0-13 · Visual baseline capture.** Turn the screenshot script into `e2e/visual-baseline.spec.ts` (tag `@visual`): it seeds a fixed month and saves the 20-screen set in 4 themes as an artifact. It is not pixel-gated, because fonts differ by OS. It is run at the end of every phase. *Verify:* the artifact set is produced.

### P1 — Signature moments (✅ DONE on `feat/premium-ux-p1-v2`, unpushed; 105 files / 945 tests green, e2e 43/43; P1-12 closed as decided-no-work — D3 = system-only)

- **P1-01 · Motion tokens** (F16). §7.1 as CSS variables plus `lib/motion.ts`. Consolidate the four spring configs, the tree tween and ad-hoc `active:scale-*`; `TrendsSection` reuses `SegmentedTabs`. *Verify:* no spring literals outside `lib/motion.ts`; existing motion tests green; reduced-motion e2e.
- **P1-02 · `<Money>` rollout** (§6). Build the component and use it in the KPI, reports, categories, drawers and ledger. *Verify:* tests for INR lakh grouping, USD, EUR, negatives, `auto` vs `exact`; aria-label is exact; `money.ts` keeps 100% branch coverage (I23).
- **P1-03 · Colour v2** (F8, §5.4–5.5). Heat ramp v2 with the inset over-budget border in all 4 themes; data-viz palette tokens in donut, bars and velocity; P3 boost.
  - *Verify:* an automated test checks:
    - adjacent heat steps ≥ 1.1:1, with monotonic luminance;
    - totals ≥ 4.5:1 on every band;
    - chart hues ≥ 3:1 against the card.

    Plus a greyscale screenshot check.
- **P1-04 · Segmented control and today disc** (F1, F20).
  - *What:*
    - Segmented control becomes a neutral track with a raised card thumb, keeping the existing `layoutId` spring, and `--accent-ink` labels.
    - Today is a filled accent disc behind the number.
    - The selected day gets a hairline ring, so `activeDate` is always visible.
  - *Verify:* the "identical pill thickness across routes" e2e stays green; `DayCell` tests.
- **P1-05 · Log → land and rolling numbers** (§7.2). `useRollingNumber` (rAF, integers only, 320 ms), the cell receive animation and tint crossfade. *Verify:* fake-timer tests (exact final value, integers only); e2e checks for `data-just-logged` on the target cell; no layout shift; reduced motion is instant.
- **P1-06 · Month transitions and one swipe model** (D5). Directional grid and label transition (View Transitions API with CSS fallback). Merge the `MonthHeader` drag and the `CalendarHome` touch handler into one gesture: horizontal swipe goes to the previous or next period. *Verify:* e2e swipes in both directions in month and week views; the long-task (< 50 ms) test stays green.
- **P1-07 · Heatmap bloom** (§7.2). *Verify:* plays once per month view and not on live data updates; ≤ 400 ms total.
- **P1-08 · First-run onboarding** (F9, D7). → SHIPPED (owner 2026-12-02): the P1-08a starter taxonomy fix (#56, PR #58) commits the categories and seed marker together so an interrupted install cannot leave a partial set. → SHIPPED (owner 2026-12-02): the deferred `e2e/list-polish.spec.ts --repeat-each=3` soak check passed 21 of 21 with zero retries on main at `effbb6d`.
  - *What:* three skippable steps.
    1. Monthly budget on the existing keypad, which calibrates the heatmap.
    2. Theme and accent with live previews.
    3. "Log your first expense", which opens Quick-Log.

    Shown with the line "Stays on this device. No account. No tracking." Lazy-loaded; `onboardingCompletedAt` goes in settings via a forward-only schema bump (I04).
  - *Verify:* fresh-context e2e reaches a tinted cell in ≤ 30 s; the skip path works; returning users never see it; calendar initial JS is unchanged.
- **P1-09 · Empty states** (F9, FR-X-02, D4).
  - *What:* stroke-icon composition plus one CTA each, on these screens:
    - Calendar: a ghost heatmap behind "Set a budget to light up your calendar".
    - Reports: "Log 3 expenses to unlock insights".
    - Ledger, Categories and the week-day view.
  - *Verify:* a component test per empty state.
- **P1-10 · Quick-Log polish** (F19).
  - *What:*
    - Chips in sentence case with two-line labels, and distinct icons for Restaurants and Groceries.
    - Keypad digits in medium weight.
    - Digits enter and exit with a 6 px move over 120 ms.
    - An invalid amount triggers a shake plus the error haptic.
  - *Verify:* the 2-tap e2e is unchanged; long names never truncate at 390 px.
- **P1-11 · PWA launch polish** (F14) ✅ DONE. iOS `apple-touch-startup-image` set (8 static PNGs from `scripts/generate-splash.mjs`), manifest `screenshots` (branded placeholders, honestly labelled), and an offline pill ("Offline — everything still works") driven by `PWAProvider.isOnline`. Field-driven follow-ups folded in: pill is transient (X dismiss, 44 pt target, 10 s auto-hide, re-arms per offline episode); lie-fi guard (`networkTimeoutSeconds` 8 s navigate/RSC, 5 s `/_next/static/` — cache always equals network, so the race is free); static launch chrome neutralised (`theme_color` + viewport default → `#F2F2F7`, runtime per-theme retint incl. legacy blue unchanged). Gotcha logged: never hand-list `public/` files in `ROUTE_PRECACHE_ENTRIES` — the Serwist injection manifest already carries them and duplicates throw `add-to-cache-list-conflicting-entries` at SW eval, killing offline. *Verify:* Lighthouse PWA; on-device splash check; offline e2e shows the pill — all green (e2e 43/43 incl. `@visual`).
- **P1-12 · Font** ✅ CLOSED as decided-no-work (D3 = system-only, owner call 2026-10-09: zero bytes, zero risk against an already-red calendar budget; SF on Apple, Roboto/system elsewhere). No code.

### P2 — Interaction depth ✅ MERGED (PR #8, `6a0ac09`)

Final merged closeout (2026-10-19): PR #8 merged at `2026-10-18T22:09:40Z` UTC; tested repair head `fa3d715` includes P2-06 `b5210d3` and the P2-09 repair/extension. CI `39169414456` PASS: quality, 120 files / 1104 tests + coverage, 14 manifest page entries, size gates calendar 209.85/215, reports 5.82/40, ledger 14.89/55, print 6.29/20 gzip kB, and 72 successful e2e outcomes (71 first-pass + one onboarding locator retry). Both visual specs passed, but PNGs were not retained. Owner reported P2-10 device check complete on 2026-10-19, while the per-trigger worksheet `aura-spend/qa-evidence/gate-p2-10-tick.md` remained unfilled. This supersedes every older local/deferred/pending annotation below except the refreshed Issue #26 P2-10 per-trigger gate note on current `main`. Post-merge main CI `39171010894` separately passed quality, 120 files / 1104 tests, 14-page manifest and the same size gates; main e2e was skipped. No local rebuild performed.

Owner accepts existing `.gitignore` additions; local `opencode.json` stays as-is and untracked. Next scope is undecided: reconcile #10/#5, prioritize currency decision #28 and budget ADR #19 before broader budget/onboarding changes, then remaining mobile/accessibility/reliability work and P3. No issues closed by this documentation refresh. → #10 CLOSED (owner 2026-10-19): evidence reconciliation confirmed the merged P2 sheet already removed the contradictory empty state and always offers the month-budget editor; no code; residual all-capped attribution deferred to ADR #19. → #11 SHIPPED locally (owner 2026-10-19, on `codex/issue-9`): edit sheet keeps amount/category/date/save visible and collapses note/tags/repeat/receipt behind a 44pt disclosure; QuickLog defaults unchanged; final typecheck + lint and 13/13 sheet tests pass, with prior details 7/7, QuickLog 14/14 and full 121 files / 1121 tests PASS; e2e updated but not executed; #9 build/size/e2e remain deferred. → REDESIGNED (owner 2026-10-20): amount-first sheet with keypad on demand, full-width editable category (quick chips + CategoryBrowser), date below, optional details disclosure, sticky 48pt Save/delete; scoped typecheck + ESLint PASS, sheet 14/14, SmartLeafChips 3/3, NumpadKeypad 10/10; manual category-change save verified; prior full-suite evidence stale; e2e unexecuted; build/size/e2e deferred. → COMMITTED locally (owner 2026-10-20, #28): explicit rate and exact preview, atomic vault conversion with audit, stale-draft guards, CSV currency, and batch optimizations; independent source review found no blockers, all tests and gates remain deferred, no push or issue closure; #19 budget ADR is next. → #28 CLOSED (owner 2026-10-20): GitHub closure verified with a note recording local-only commit 759965b and outstanding acceptance checks; next is #12 research and category/ADR #19 decisions, with no implementation or testing authorized. → #19 ADR-001 ACCEPTED (owner 2026-10-20): month budget is the primary hard ceiling; category caps are optional soft sub-envelopes with envelope rollup; over-allocation is a warning, not a block; zero/missing means uncapped; docs committed locally on `codex/issue-9`; #14 implements, #10/#12/#13/#18 rescoped; no push/merge. → #12 SHIPPED locally (owner 2026-10-21): amount-only Save creates or reuses a real uncapped Uncategorized system category; chip auto-save, currency guards, and ledger/report attribution preserved; system category is read-only and excluded from pickers; independent logic review found no blockers; tests and all gates remain unrun; no push/merge/closure.

- **#14 · Re-think month-budget creation and management together with category budgets.** → IMPLEMENTED locally (owner 2026-10-21): ADR-001 envelope targets, shared month management, at-limit and projection copy, descendant attention, allocation warnings, and a dismissible repository-backed notice; existing financial values preserved, regression cases written but unrun, all gates and publication deferred. → VERIFIED locally and committed (owner 2026-10-21): typecheck/lint PASS, serial units 124 files / 1216 tests, 14 manifest pages, size calendar 213.12/215, reports 5.82/40, ledger 14.52/55, print 5.84/20; e2e ran 74/75 with the sole Undo-locator failure fixed and that spec re-run 2/2, no full e2e re-run per owner; commit 16b268b fast-forwarded into local codex/issue-9, #14 closed with evidence, still local-only and unmerged to main; next is #13.

- **#18 · One-time month-budget suggestion from actual spending.** → IMPLEMENTED locally (owner 2026-10-21): observation starts on first Month-view evaluation with saved expense; one atomic claim per vault lifetime after 14 complete local days; sample halves, positive spend and no-positive-budget gates; BigInt `max(S×D, M×14)` rounding to whole currency units; neutral inline card with use/edit/skip; conditional save rechecks currency, budgets and expense evidence; manual budgets suppress and restores preserve consumed markers. → FIXED locally (owner 2026-10-21): a positive manual budget now writes the suppression marker even before observation starts, so clearing it later cannot resurrect the offer; success now commits haptics and shows a standard toast; browser coverage adds the edit-and-save journey. Tests, typecheck, lint, build, size, coverage and e2e remain unrun; no commit, push or closure authorized. → SHIPPED LOCALLY (owner 2026-10-22): final independent source review found no blockers, including month-restoration regression coverage; owner reports tests/build/e2e PASS, size calendar 173.13/215 and print 5.10/20 PASS but reports 51.83/40 and ledger 57.55/55 FAIL (issue #5 updated); manifest readback has 14 entries, no checks rerun or committed-head proof claimed; one ticket commit and integration into local codex/issue-9 authorized, no push/main merge/closure, next recommended issue #5. → SHIPPED (owner 2026-10-31): merged through PR #29 as `533e444` with the retirement regression and passing 131-file/1388-test PR acceptance, while a separate currency-gate Retry failure remains in post-merge main CI. → CLOSED (owner 2026-12-04): an audit of `main@d6d199d` verified `BudgetSuggestionCard.tsx` and `budget-suggestion.spec.ts` on the default branch under green CI `47126259223` and `47119978631`.

Owner update (2026-10-19): review and commit these closeout docs on `codex/docs-p2-closeout` from verified main; no push/merge authorized. Then start #9 research on a separate branch from main and present an implementation plan for approval; #28 deferred. No work on main until explicitly authorized; no local build.

Historical pre-publication evidence:

Closeout (2026-10-19): all implementation tickets delivered, redirected or skipped; PR #8 pushed through `d8288b5`, not merged. CI run `39161757282` passes quality, 120 files / 1080 unit tests, 14-page manifest, all four size budgets and 71/71 e2e including visual captures. Owner confirms device/build completion. Pre-repair review recommended hold for P2-09 cap-write semantics and P2-06 pinch scale/coordinates; approved local repairs and their verification are recorded below. CI does not retain visual PNGs. Historical ticket evidence below is preserved; closeout annotations supersede deferred/pending status.

Approved repairs (owner 2026-10-19; pre-publication verification snapshot): the two findings are corrected; typecheck/lint and targeted regression suites pass (sheet 11, tree 28, zoom math 8; sheet count superseded by the extension below). Scoped review passes; full-suite/build/size/e2e evidence for these repairs is deferred, with no local rebuild per owner instruction. Earlier CI applies to pushed `d8288b5` only. Publication subsequently approved (owner 2026-10-19): P2-06 repair committed as `b5210d3`, P2-09 repair/extension follows in its own ticket commit; push to PR #8 authorized for fresh remote CI. No merge authorized.

- **P2-01 · Long-press a day for quick actions** (Log here · View day · Copy total). 350 ms with a tick haptic; `ContextMenu` / `Shift+F10` on desktop. → REDIRECTED (owner 2026-10-11): tap → Day Detail already covers Log-here/View-day; only Copy shipped — header + per-row copy icons in `DayDetailDrawer` and week `DayTimeline` (right-aligned; rows pointer-only, header is the AT route). New: `src/lib/clipboard.ts`, `src/utils/dayCopy.ts`. Prototype kept on `feat/premium-ux-p2` (`42c7d50`). → REDIRECTED (owner 2026-10-19, #9): local ticket replaces row copy with accessible trash → confirmation → shared 5s Undo in Month/Week, keeps header copy, adds modal-local Undo/confirmation-first Escape; review, serial units 121 files / 1117 tests and final-focus typecheck/lint + shared-action 7/7 PASS; issue closed by owner request, build/size/e2e deferred, no push/merge authorized.
- **P2-02 · Row swipe actions** in the ledger and day lists: swipe left to delete with Undo, right to edit. Pointer events, no dependency; measure the ledger budget. → SHIPPED ledger-only (owner 2026-10-11): `SwipeRow` reveals Edit/Delete (reveal-then-tap; delete reuses `deleteWithUndo`); tap → editor stays the AT route. Ledger 8.41→10.51KB. Day lists deferred (week rows sit inside the P1-06 period-swipe container).
- **P2-03 · Day Detail snap points** (half and full). → SHIPPED Day-Detail-only (owner 2026-10-11): opt-in `SheetShell` snaps; Day Detail engages only when content exceeds half the viewport, opens at full, toggle collapses to a true half-viewport point (`aria-expanded`). ~0 new library bytes (Vaul API already bundled).
- **P2-04 · FAB and tab bar on scroll.** The FAB tucks away on scroll-down and returns on scroll-up; "+" rotates to "×" while Quick-Log is open; optional compact tab bar (iOS 26 Liquid Glass behaviour). → SHIPPED tuck + drawer-hide (owner 2026-10-11): every FAB instance tucks on scroll-down past 64px (8px hysteresis, `dur.quick`) — calendar, categories and reports alike — and hides behind any open drawer; no tuck under reduced motion. Rotation DELIBERATELY DROPPED: the open sheet paints above the FAB (same z-50, later DOM), so × would be invisible — hiding is the honest affordance. Compact bar moved to P3-08.
- **P2-05 · Charts and progress motion.** Bars and rings fill from 0 on first view; donut sweep-in; 30 ms bar stagger; over-budget bars show the overflow instead of clamping at 100%. The gauge stays static and only its number rolls. → SHIPPED (owner 2026-10-11): mount-only CSS entrances (fill/sweep/fade, 30 ms stagger capped at 8, transform+opacity only, reduced-motion exempt); over-budget shows an overshoot nub + truthful aria on budget bars (utils stay clamped); gauge arc static, only its number rolls. Reports chunk only, no new deps.
- **P2-06 · Tree polish.** Folded nodes use the free width (no "Food & Dini…"), with a child count and mini budget bar; children slide out from the parent edge; collapse gets an exit via a closing state. Scope (owner 2026-10-11): plus pinch-zoom (D11: clamp 0.5–1.5, matching steps), badge health rings on node avatars, spotlight mode (auto-expand + dim + pan to over-budget paths), and a domino-fold cascade on fold-all/Reset. → SHIPPED (owner 2026-10-11): 232px parent cards (count pill, badge ring — bars removed, ring owns health; parents never shrink on expand); parent-edge entrances + connector fade (30ms cap 8); CSS-only collapse exit + domino Reset; pinch-zoom per D11 with button parity; spotlight (expand+dim+pan to over paths). Follow-up (owner 2026-10-11): ring-inside avatars, integer rollups, zoom stepper + sticky toolbar + canvas collapse (default-minimized 300 + fade hint), canvas floor 480, default zoom 0.75×. Tree chunk only; List batch (D12) shipped alongside: sort, integers, ring-over replacing bars, attention, counts, exits, sticky, drill. Suite now 119 files/1051 tests; re-measure (build+size+e2e) deferred to the next authorized rebuild. → SHIPPED repair locally (owner 2026-10-19): touch/wheel zoom now uses effective scale and canvas-local anchoring with midpoint travel; tree 28/28 + zoom math 8/8, typecheck/lint and scoped review pass; build-gated recheck deferred.
- **P2-07 · Ledger redesign** (F18). Row anatomy: icon badge · note or sub-category · parent · time. Relative dates, U+2212 minus, custom filter pills and a date-range sheet instead of native inputs. → SHIPPED (owner 2026-10-13): S1 badge + note-or-leaf/parent + time subline (ISO date sr-only, transfer sign unchanged) + S2 custom type/category dropdowns in the original boxed layout (screenshot parity; color dots, subtree parity, Escape/outside-close) + S3 REVISED (owner 2026-10-13): dates stay inline as before — sheet dropped. Suite green; size re-measure deferred to the next authorized rebuild.
- **P2-08 · Desktop keyboard shortcuts** (N, ←/→, T, /, 1–4) with a `?` cheat sheet. → SKIPPED (owner 2026-10-13): desktop shortcuts not wanted for now — ticket closed as decided-no-work, no code.
- **P2-09 · Budget quick-adjust.** Tapping the over-budget chip opens a sheet with the categories driving the overspend and inline cap editing. → SHIPPED (owner 2026-10-13): over chip is a 44pt button opening OverspendSheet (5th AppDrawers dynamic, zero calendar initial-JS — calendar still 209.81/215) with over-band drivers ranked by overage + inline cap edits via the live forest; Done dismisses. Suite green: 7 unit + 4 e2e, full gate 71/71 e2e on a fresh 14-page export. → SHIPPED repair locally (owner 2026-10-19): editor reads/writes own cap, empty clears only own and retains children; 11/11 tests cover unchanged/replaced/cleared caps with capped children, typecheck/lint and scoped review pass; build-gated recheck deferred. → SHIPPED extension locally (owner 2026-10-19): selected-month overall budget editor with positive-only awaited prefill/save and retries, actual monthly overage, and sheet-local coral uncapped root contributors when the month is over budget; child caps/daily overrides/payday/other months preserved, typecheck/lint + 26/26 sheet tests + scoped review pass; e2e spec updated, execution/build/size deferred.
- **P2-10 · Tactile sound** (TECH_STACK §13 tier 3, default off). It's the only tactile channel iOS gets. Experiment: iOS 18 switch-input haptic behind feature detection, shipped only if verified on device. → SHIPPED Tier-3 tick only (owner 2026-10-14): ≤30ms WebAudio blip mirroring all Tier-1 triggers, `audioTickEnabled` default-OFF + master-gated, Settings toggle with honest silent-mode copy; switch-input stays an uncommitted spike (no such API exists to detect). Structural scan flipped to default-OFF-proof. Gates green 2026-10-14 (typecheck/lint, unit incl. 12 hook tests, 14-page export, size 4/4 with calendar +0.02KB, full e2e 71/71). Follow-up (owner 2026-10-14): over-chip tap + ledger-editor save + overspend-cap save tick, unit-asserted, gates re-green (71/71 e2e, size 4/4 unchanged). Ledger-only gate (owner 2026-10-14): editor payload carries `origin`, day-surface saves stay silent; full unit 120/120 files, 1078/1078 tests green, no rebuild per owner order. Device gate (owner live preview) PENDING on all triggers. → REDIRECTED (owner 2026-12-03, issue #26): historical 2026-10-19 owner confirmation is preserved above; per-trigger worksheet `aura-spend/qa-evidence/gate-p2-10-tick.md` is refreshed against `origin/main` (`5b8fa34`) and awaits owner physical device execution (`PASS`/`FAIL`/`UNRUN`). → CLOSED (owner 2026-12-04): PR #65 merged as `7427f0d`, the owner reported that the device check passed (`"Device check passed!"`), and Issue #26 closed; local gitignored `aura-spend/qa-evidence/gate-p2-10-tick.md` notes that overall pass while keeping its 26 unitemized trigger rows as `UNRUN`. → EXTENDED locally (owner 2026-12-04, issue #23 on `feat/issue-23-sound-tick-prompt`): added dynamically imported `AudioTickPromptCard` on Calendar idle after 10 live expenses (`Enable` with gesture preview tick / session-only `Not now` / permanent `Never ask again`), `AppSettings.audioTickPrompt` persistence + Settings sync + restore preservation, silent-mode honesty copy, and unit/E2E coverage (local `typecheck`, `lint`, and 10 targeted unit files / 171 tests PASS plus `kaddu-reviewer` PASS; full coverage, build, size, E2E, and a11y gates deferred to GitHub PR CI, and physical device checks in `aura-spend/qa-evidence/gate-issue-23-audio-prompt.md` remain `UNRUN`). → SHIPPED (owner 2026-12-06, PR #68 as `edcdb97`, Issue `#23` closed): fixed `e2e/a11y-targets.spec.ts` drawer-animation timing in `ed57e80`, passed PR CI `47686851900` (incl. `78/78` `a11y`) and `main` CI `47689778987`, and cleaned up `feat/issue-23-sound-tick-prompt`; physical checks in gitignored `aura-spend/qa-evidence/gate-issue-23-audio-prompt.md` stay `UNRUN`.
- **P2-11 · Header density (only if D8).** Make "September 2026" the page title with chevrons, saving one row above the grid. → IN PROGRESS (owner 2026-10-15, all 3 screens): `PageHeader` dense mode docks the stepper pill (month h1) into row 1 with trailing beside it, 44pt chevrons, per-screen testids kept; Categories counts moved to the sticky summary (chip + search overflow row 1 at 390px); Settings/Transactions keep the `text-headline` one-row title (nothing to merge, peers match); unit-gated, build+size+e2e deferred to the next authorized batch per the no-rebuild order. → SHIPPED (owner confirmation recorded 2026-10-19): pushed as `d8288b5`, build verification complete; CI quality/unit/build/size/e2e green on that SHA, superseding the deferral.

Every P2 ticket is verified by unit/e2e tests for the behaviour, reduced-motion and keyboard parity, 44 pt targets, and a size-limit check, plus a per-ticket device gate note ([DEVICE_GATE_TEMPLATE.md](../DEVICE_GATE_TEMPLATE.md)) for tactile, audible, or animated behavior.

### P3 — Premium features (decision-gated)

- **P3-01 · Desktop and tablet layout** at ≥ 1024 px: side rail navigation, calendar plus a persistent day pane, and max widths (F13).
- **P3-02 · Month recap card** (spent vs budget, calmest day, top category, heatmap thumbnail), shareable as an image rendered offline on canvas.
- **P3-03 · Year heatmap** (365 days; tap a day to open Day Detail).
- **P3-04 · Premium palettes.** Two or three new themes on the v2 roles, behind the same contrast gates.
- **P3-05 · App lock** with passkey/biometrics (WebAuthn platform authenticator) on open. It's a gate, not encryption; ADR required.
- **P3-06 · Explore with sample data.** A separate sandbox database, clearly labelled, one tap to exit.
- **P3-07 · Pro packaging.** Decide which P3 items plus Sprint 08 cloud sync form "Pro" (D10).
- **P3-08 · Compact tab bar** (from P2-04, future planning — owner 2026-10-11): icon-only Liquid-Glass pill condensing on scroll, re-expanding on scroll-up/idle. Gated on proving label legibility + 44pt targets survive and the shared-element pill doesn't re-measure mid-flight.

---

## 9. Guardrails

The four gated-route measurements below come from [PR 29 CI](https://github.com/Anupam-Sing-h/visual-spend-manager/actions/runs/41129366897) at `4fa4731`, whose file tree matches merged main `533e444`. Post-merge main build-budget was skipped after a unit failure, so these are PR measurements. The ungated Categories measurement remains historical. See the [current handoff](../HANDOFF_2026-10-31_DEPENDENCY_READINESS.md).

| Gate | Now | Limit | Headroom | Rule for this track |
| --- | --- | --- | --- | --- |
| Calendar initial JS | 190.81 KB | 215 KB (A19, raised 2026-10-09) | 24.19 KB | keep ≤ 210 KB; every P2 ticket measures; breach reopens the share-Dexie product fix (issue #5) |
| Reports incremental | 5.80 KB | 40 KB | 34.20 KB | chart motion lives here |
| Ledger incremental | 1.49 KB | 55 KB | 53.51 KB | CSS first; measure every ticket |
| Export/print | 5.25 KB | 20 KB | 14.75 KB | untouched |
| `/categories` first load | 243 kB | not gated | — | no regression |

**Invariants that apply throughout:**

| Invariant | What it requires here |
| --- | --- |
| I01 | Animations interpolate integer cents, display only |
| I12 | Everything above is native CSS or Web APIs; no new runtime dependency without an ADR |
| I14 | Tab switch < 100 ms, no flicker |
| I15 | Nothing adds a tap to logging |
| I16 | Tabular numerals |
| I17 | Feature-detect haptics, sound, View Transitions and WebAuthn |
| I18 / I19 | Glass only on chrome; ≤ 2 stacked backdrop filters |
| I20 | Fonts and splash images precached |
| PRD §8.4 | 44 pt targets, 4.5:1 text, reduced motion and transparency |

**Phase gate:** each phase ends with typecheck, lint, unit, build, size, e2e and the `@visual` capture in all four themes. Commits and branches follow `DEVOPS.md`.

## 10. Decisions — resolved 2026-10-08 with reasons (open items kept)

| # | Decision | Resolution + reason |
| --- | --- | --- |
| D1 | Accent treatment in light themes | Decided P0: deep fills + white text (§5.1); legacy themes frozen byte-identical, fixes ship as 4 additive v2 themes. Reason: owner freeze constraint; AA in new themes, zero regression risk in old. |
| D2 | Heat ramp | Decided P1: stronger pastel steps + inset border, **v2 themes only** (legacy freeze holds). Reason: same freeze constraint; v2 ramps clear ≥1.1:1 with no tuning. |
| D3 | Font | Decided P1 (owner call 2026-10-09): **system-only** — zero bytes/risk vs Inter subset cost against the red calendar budget. P1-12 closed with no work. |
| D4 | Empty-state art | Decided P1: stroke-icon compositions. Reason: satisfies both PRD FR-X-02 and UI_DESIGN_SPEC §4.2 with no spec change. |
| D5 | Calendar swipe | Decided P1: swipe = prev/next period only; mode via toggle. Reason: swipe-to-switch-mode conflated navigation with mode; one gesture, one meaning. |
| D6 | KPI reference date | Decided P0: always today. Reason: as-of-selected-day silently inflated projections (~4.7× observed). |
| D7 | New behaviours (onboarding, long-press, row swipe, shortcuts, sound, sample data) | Decided P1: **approve all as additive FRs**. Reason: owner approved the full set; onboarding (first of them) shipped in P1-08. |
| D8 | Header | Decided P0: keep RC6 `PageHeader`. Revised P2-11 (owner 2026-10-15): dense month-title variant, uniform on Calendar + Categories + Reports; Settings/Transactions keep the headline title (owner 2026-10-15). |
| D9 | Desktop investment | **Open** (after P2 unless pulled forward). |
| D10 | Monetisation | **Open** (define Pro alongside Sprint 08 cloud sync, or later). |
| D11 | Tree pinch-zoom range | Decided P2-06 (owner 2026-10-11): pinch scale clamped to **0.5–1.5**, and the step buttons extended to the same bounds (`[0.5, 0.75, 1, 1.25, 1.5]`, default **0.75×**) so every reachable scale is button-accessible. Updated (owner 2026-10-11): default dropped 1× → 0.75× — the denser entry fits parent + child columns on phones without panning, and the zoom-% readout taps back to it. Reason: 0.5 is the existing `MIN_FIT_SCALE` floor — the 44px/90px-pitch hit-zone invariant holds exactly there and breaks below it (worse under zoom-out); 1.5 caps before the phone canvas becomes a keyhole (less than one node column visible, pan-only navigation); bound-matching steps keep gesture and keyboard/AT at parity with no gesture-only state. |
| D12 | List polish batch | Approved P2-track (owner 2026-10-11): (a) sort control (spend ↓ · % of budget · A–Z, lives on the sticky line); (b) integer amounts + ring-over-avatar REPLACING parent bars; (c) "Needs attention" over-budget group pinned top; (d) count chips on parents; (e) CSS-only collapse exits; (f) 36px sticky summary (month spent · over count); (g) parent-only ledger drill icon (tap expands, pencil/sub-taps edit — unchanged). Dropped: row swipe (segment-switch veto), cap stepper (Edit drawer covers it), density/CmdK (desktop paradigms). Reason: top value÷effort per audit; motion-free (List carries no motion runtime); shared pieces duplicated-tiny, never extracted across chunks. |

## 11. How we'll know it worked

- Zero WCAG AA text-contrast failures across 4 themes × 4 accents (automated from P0).
- A new user reaches a first logged, heat-tinted day in ≤ 30 s (e2e from P1).
- Routine log stays under 3 s end to end (PRD §1.3) with an unchanged tap count (I15). INP ≤ 100 ms on keypad and chip taps (stricter than the 200 ms budget).
- All four size gates pass, with the calendar route ≤ 175 KB.
- Every animation has a documented reduced-motion variant.
- Optional qualitative check: a 5-user test with "How would you feel if you could no longer use AuraSpend?", aiming for ≥ 40% "very disappointed".

- **#13 · Re-think new-user onboarding approach.** → SHIPPED LOCALLY (owner 2026-10-21): direct calendar, optional first-expense invitation, separate currency confirmation, normal QuickLog, and optional viewed-month budget; owner confirmed nine manual flows, independent review found no blockers, quality and affected unit rechecks pass; automated browser proof is inconclusive because the preview was unavailable, release gates remain deferred, and owner authorized a ticket commit, local integration into codex/issue-9 and GitHub closure. → SHIPPED (owner 2026-10-31): picker code/revision synchronization is fixed in `4fa4731` and merged as `533e444`, but a different initial-history Retry case fails in post-merge main CI and awaits diagnosis.
- **#21 · Pre-save overspend projection ('this will put X over - continue?').** → REDIRECTED and implemented locally (owner 2026-10-22): saves proceed without confirmation; one post-save notice prioritizes the month, then the closest crossed category target, within existing save feedback and QuickLog Undo. Advisory failures never reject saves; superseded notices stay silent. Independent source review found no blockers; tests are updated but all execution and browser proof remain deferred; uncommitted and local-only. → SHIPPED LOCALLY (owner 2026-10-27): the fast-save notice repair and regression tests remain uncommitted; scoped tests passed, owner reports full build, tests and size passed, and browser acceptance remains incomplete as recorded in the [handoff](../HANDOFF_2026-10-27_ISSUE_21_ACCEPTANCE.md). → SHIPPED LOCALLY (owner 2026-10-29): the repair was committed as `e642a3e`; ledger browser acceptance remains incomplete. → SHIPPED (owner 2026-10-30): ledger save, notice and reload persistence passed owner-reported manual acceptance on the export built at `7006814`; fresh build and four size gates pass, automated browser execution remains inconclusive, and main integration is pending. → SHIPPED (owner 2026-10-31): the accepted post-save notice and ledger persistence flow are merged as `533e444` with passing PR CI and its recorded browser retry, while the separate main currency-gate Retry failure remains unresolved. → CLOSED (owner 2026-12-04): an audit of `main@d6d199d` verified `overspendNotice.ts`, `overspend-confirm.spec.ts`, and `ledger-overspend.spec.ts` under green CI `47126259223` and `47119978631`.
- **#24 · Accessibility hardening pass before P3.** → SHIPPED (owner 2026-11-26): automated device-width audit accepted (no unexcepted axe violations with two signed exceptions, 1,360 target checks, 0 failures, 6 motion surfaces); physical-device spot-check deferred.
- **#16 · Row titles truncate at mobile widths.** → SHIPPED (owner 2026-12-01): merged as `6aa54d0` through PR #50. Layout-only `.row-title`/`.row-amount` utilities in `src/app/globals.css` keep the full title in the DOM for assistive technology, ellipsize Week, Day Detail expense and income, and Ledger rows, and keep amounts exact and nowrap; Day Detail rows keep 44pt minimum heights. A 16-case browser matrix covers 360px and 390px across all eight themes; CI run 46626740025 passed every job.
- **#17 · Trends chart tooltips show raw ISO dates and zero values.** → SHIPPED (owner 2026-12-03, PR #64 as `6e17075`, Issue #17 closed): the update adds cached UTC-safe `Intl.DateTimeFormat` labels in `chartDate.ts`, aligns `"No spend"` tooltips across `DailyBarChart` and zero-cumulative `CumulativeLine` days, keeps `$0.00/day` in `VelocityBars`, empty rings in `DonutChart`, and `ChartA11y` intact, adds a scrub-click guard, and adds `e2e/reports-tooltips.spec.ts`. Local checks passed (132/132 unit files, 123/123 E2E, and 77/77 a11y), and PR CI `47107470139` passed.
- **#27 · New Category icon picker (2-row horizontal scroll, tap-to-label, settled focus).** → SHIPPED (owner 2026-12-03, PR #66 as `d6d199d`, Issue #27 closed): `CategoryEditDrawer` now renders a 2-row horizontal icon radiogroup with a visible `selected-icon-label` badge driven by `iconAriaLabel()`, compacts mobile spacing so `drawer-cap` stays visible at `390x844` with `44x44` targets preserved, and defers New-mode `#cat-name` focus until `slideFromBottom` settles. It also normalizes legacy icons and adds `e2e/category-icon-picker.spec.ts` plus `a11y-motion.spec.ts` coverage; PR CI `47119978631` and `main@d6d199d` CI `47126259223` passed, and the owner reported that the device check passed on `2026-12-04`.
- **#5 · Size gate reports incremental ~50 KB vs 40 KB PRD budget.** → CLOSED (owner 2026-12-04): an audit of `main@d6d199d` verified `.size-limit.mjs`, `audit-size.mjs`, and `e2e/size-attribution.spec.ts`, with passing `build-budget` and 15/15 `test:size` in CI `47126259223` and `47119978631`.
- **#11 · Simplify Edit Expense (collapse optional details, reduce scroll).** → CLOSED (owner 2026-12-04): an audit of `main@d6d199d` verified that the PR #29 (`533e444`) changes in `TransactionEditSheet.tsx`, `TransactionEditSheet.test.tsx`, and `e2e/ledger-swipe.spec.ts` remain live under green CI `47126259223` and `47119978631`.
- **#20 · Confirm step for large-amount saves (threshold-gated).** → IMPLEMENTED on `feat/issue-20-large-amount-confirm` (owner 2026-12-07): added optional `AppSettings.largeAmountConfirmThresholdCents` (`largeAmountConfirm.ts`, `INR` ₹10,000 / `USD`/`EUR`/`GBP` 200 default, `0` = off), inline `QuickLogDrawer` confirmation (`>=` threshold, `Escape`/`Back to edit` restores state without preselecting chips, below-threshold flow unchanged for I15), Settings Preferences editor (`Save`, `Never ask (0)`, `Reset to default`), atomic `convertVaultCurrency` threshold scaling / empty-vault reset / snapshot restore adoption, and unit + E2E coverage (full build/CI deferred to Origin GitHub Actions). → SHIPPED (owner 2026-12-07, PR #69 as `55c0afc`, Issue `#20` closed): passed PR CI `47794870079` and `main` CI `47809037983`, and cleaned up `feat/issue-20-large-amount-confirm`; physical checks in gitignored `aura-spend/qa-evidence/gate-issue-20-large-amount-confirm.md` stay `UNRUN`.
- **#73 A1 · Undo covers Next month.** → IMPLEMENTED (owner 2026-12-24, PR #74 open): replaced fixed Sonner toasts with an in-flow `NoticeHost` below page headers and overlay hosts in `SheetShell` and the remaining modals and drawers; Day Detail keeps its inline Undo and suppresses the duplicate delete notice; removed the unused `sonner` dependency; added the owner-approved 44px pace navigator fix at 320px. PR #74 CI run `52510772350` passed every required job on `cac8d4d`: quality, 135 unit files / 1474 tests, static export with 14 manifest entries and all size gates, 78 a11y tests, 71 plus 63 browser tests across both shards including the 360px and 390px A1 notice spec, browser report and `e2e-smoke`; `browser / export` was skipped by workflow design. Temporary artifact-upload and report `continue-on-error` stopgaps remain until the owner removes them after quota and retention cleanup; merge is pending.
