# Master UI/UX Design Specification & Screen Generation Blueprint (v3.0)

**Project Name:** AuraSpend (Calendar-Centric Personal Expense Management App)  
**Target Platform:** Mobile-First Offline PWA / Responsive Web App (Optimized for iPhone 390×844pt to Desktop)  
**Design Paradigm:** Native iOS 18/26 Precision & Restraint with Genuine Liquid Glass Navigation  
**Document Purpose:** Single Source of Truth (SSOT) and definitive screen-by-screen specification for UI designers, AI design agents (Google Stitch), and frontend engineers.

---

## 1. Product Context & Core Mental Model

AuraSpend is a mobile-first, offline-first personal expense management application designed around a calm, tactile, and trustworthy experience—reminiscent of Apple Health, Apple Wallet, and Apple Settings.

```
+---------------------------------------------------------------------------------------------------+
|                                      CORE MENTAL MODEL HIERARCHY                                  |
|                                                                                                   |
|  1. CALENDAR AS HOME SCREEN:                                                                      |
|     The calendar is not a secondary date picker—it is the central hub. Every date cell visualizes |
|     daily totals, spending velocity (pastel heatmap), and upcoming bill commitments.              |
|                                                                                                   |
|  2. STRICT TWO-TIER CATEGORY TAXONOMY:                                                            |
|     Every expense belongs to a clean Parent Category -> Sub-Category hierarchy.                   |
|     (e.g., Food & Dining -> Cafes & Coffee). Eliminates clutter while enabling deep analytics.    |
|                                                                                                   |
|  3. TOP-DOWN DRILL-DOWN ANALYTICS:                                                                |
|     Monthly reports drill smoothly from macro financial health (Net Savings, Inflow/Outflow) into |
|     interactive category donuts, sub-category distributions, and date-grouped transaction ledgers.|
|                                                                                                   |
|  4. DISCIPLINED TWO-MATERIAL SYSTEM:                                                              |
|     Clear, rigid separation between what is "flat readable data" and what is "floating glass UI".  |
+---------------------------------------------------------------------------------------------------+
```

---

## 2. The Two Material Systems (Design System Foundation)

Every screen strictly segregates UI elements into two distinct material layers. **Liquid Glass must never bleed onto flat data surfaces, and flat surfaces must never borrow glass/blur treatments.**

```
+---------------------------------------------------------------------------------------------------+
|                                 MATERIAL LAYER ARCHITECTURE                                       |
+----------------------------------------------------+----------------------------------------------+
| A. FLAT CONTENT LAYER (100% Solid Data)            | B. LIQUID GLASS CONTROL LAYER (Floating UI)  |
+----------------------------------------------------+----------------------------------------------+
| • Screen canvas backgrounds                        | • Global 4-tab bottom navigation bar         |
| • Transaction list cards & grouped-list rows       | • Floating Action Button (FAB)               |
| • Report metric cards, donut & bar charts          | • Sticky headers when content scrolls under  |
| • Calendar date cells & day-strip cards            | • Modal bottom sheets (Day Detail, Bill,     |
| • Category tree canvas, nodes, and connector lines |   Category Node Edit Sheet)                  |
| • Form fields, numeric keypads & pill chips        | • Full-screen overlay scrims (30-40% black)  |
+----------------------------------------------------+----------------------------------------------+
```

### 2.1 Flat Content Layer Specifications
- **Solid Surfaces:** Solid colors with zero transparency, zero backdrop blur, and zero decorative glow.
- **Hairlines:** 1px borders (`#E5E5EA` in light mode, `#38383A` in dark mode).
- **Purpose:** Maximizes contrast and legibility for numbers, text, and financial analytics.

### 2.2 Liquid Glass Control Layer Specifications
- **Refractive Material:** 70–85% passthrough of underlying scrolling content with soft optical distortion (`backdrop-filter: blur(20px) saturate(180%)`).
- **Specular Highlight:** Thin, soft 0.5–1px top-lit light-catching edge along the upper border (`linear-gradient(180deg, rgba(255,255,255,0.6) 0%, rgba(255,255,255,0.1) 100%)`).
- **Lensed Rim:** High-precision, faint 0.5px brighter rim on circumferences (FAB) and top sheet corners.
- **Diffused Elevation Shadow:** Ultra-soft, low-opacity shadow (`box-shadow: 0 8px 32px rgba(0, 0, 0, 0.08)` in light mode) indicating elevation without visual heaviness.

---

## 3. Color & Aesthetic System

### 3.1 Light Mode (Primary / Default)
- **Screen Background:** `#F2F2F7` (iOS grouped-table background gray)
- **Flat Surface Cards:** `#FFFFFF` with 1px hairline border `#E5E5EA`
- **Liquid Glass Control Surfaces:** Translucent white-tinted glass layer with specular rim
- **Primary Typography:** `#1C1C1E` (iOS near-black)
- **Secondary / Meta Typography:** `#8E8E93` (iOS medium neutral gray)
- **Divider Hairlines:** `#E5E5EA`
- **System Accent Color:** `#007AFF` (Apple System Blue). Used **strictly** for:
  - Primary action buttons (CTA)
  - Active tab indicators & selected segment pills
  - Today's calendar date marker
  - Positive cashflow / income markers
  - Selected category node borders and active connector lines
- **Budget Health Scale (Reserved ONLY for heatmap cells, budget bars, & deltas):**
  - *Under Budget (<75%):* Pale Mint Green (`#E8F5E9` bg / `#2E7D32` text/bar)
  - *Near Budget (75–95%):* Pale Amber (`#FFF8E1` bg / `#F57F17` text/bar)
  - *Over Budget (>100%):* Pale Coral Red (`#FFEBEE` bg / `#D32F2F` text/bar)
- **Curated Category Palette (Icon badges only):**
  - Muted Orange (`#FF9500`), Green (`#34C759`), Blue (`#007AFF`), Purple (`#AF52DE`), Teal (`#30B0C7`), Gray (`#8E8E93`).
  - Rendered as pale circular backgrounds (15% opacity) with the full-strength hue for the 1.5px stroke icon.

### 3.2 Dark Mode (Strict Inverted Twin)
- **Screen Background:** `#0A0A0A` (Deep true black)
- **Flat Surface Cards:** `#1C1C1E` with 1px hairline border `#38383A`
- **Liquid Glass Control Surfaces:** Translucent dark-tinted glass with subtle specular rim
- **Primary Typography:** `#FFFFFF` (High contrast pure white)
- **Secondary Typography:** `#8E8E93` (Muted gray)
- **System Accent Color:** `#0A84FF` (Dark-mode Apple System Blue)
- **Budget Health Scale & Category Colors:** Identical hues adjusted for dark-canvas WCAG AA contrast.

---

## 4. Typography, Iconography & Layout Rules

### 4.1 Typography Standards
- **Primary Font Family:** SF Pro Text / SF Pro Display or Inter (fallback: system sans-serif).
- **Tabular Numerals:** `font-feature-settings: "tnum"` / `font-variant-numeric: tabular-nums` applied to **all** currency amounts and financial tables to ensure decimal and digit alignment.
- **Strict 3-Size Hierarchy per Screen:**
  1. *Large Headline:* 28–34px Semibold (Screen Titles) / 48–56px Bold (Numeric keypad amount entry).
  2. *Medium Title / Sub-header:* 17px Semibold (Card headers, row titles, section labels).
  3. *Body / Meta Text:* 14–15px Regular (Descriptions, timestamps, secondary captions).
- **Section Headers:** 13px Uppercase, `#8E8E93`, Semibold, tracked (`letter-spacing: 0.05em`), positioned **above** grouped cards (never inside).

### 4.2 Iconography & Visual Assets
- **Single-Line Stroke Icons:** Uniform 1.5px stroke weight (SF Symbols or Lucide Icons).
- **Zero Saturated Novelty:** No filled icons, no mixed stroke weights, no emoji in production UI.
- **No Decorative Gradients or Illustrations:** Clean, data-dense, distraction-free fintech utility.

### 4.3 Spacing, Radii & Touch Targets
- **Base Grid:** 8pt grid system (8px, 16px, 24px, 32px, 48px).
- **Horizontal Screen Margins:** 20px on mobile viewports.
- **Corner Radii:**
  - Content Cards / List Containers: `14px`
  - Hero KPI / Summary Cards: `16px`
  - Liquid Glass Floating Sheets: `28px` (top-left and top-right corners only)
  - Pill Chips / Buttons: `9999px` (full pill) or `12px` (standard button)
- **Touch Target Standard:** Minimum `44×44pt` bounding box for all interactive controls (Apple HIG compliant).

---

## 5. Navigation Architecture & User Journey Map

The app features a unified **4-tab Liquid Glass bottom navigation bar** across all primary screens. Modals, sheets, and nested sub-screens slide over the view and dismiss cleanly.

```mermaid
graph TD
    subgraph Primary Tab Navigation (Liquid Glass Tab Bar)
        TAB1[Tab 1: Calendar Home]
        TAB2[Tab 2: Category Manager]
        TAB3[Tab 3: Monthly Reports]
        TAB4[Tab 4: Settings Home]
    end

    subgraph Calendar Flows
        TAB1 -->|Toggle| S2[Screen 2: Week View]
        TAB1 -->|Tap Date Cell| S3[Screen 3: Day Detail Sheet]
        TAB1 -->|Tap Scheduled Bill| S6[Screen 6: Recurring Bill Sheet]
        TAB1 & S3 -->|Tap '+' FAB| S4[Screen 4: Add Expense - Step 1]
        S4 -->|Select Category -> Next| S5[Screen 5: Add Expense - Step 2]
        S5 -->|Save Expense| TAB1
    end

    subgraph Category Flows
        TAB2 -->|Toggle Tree View| S8[Screen 8: Spatial Tree Graph]
        TAB2 & S8 -->|Tap '+' / Edit| S9[Screen 9: Add/Edit Category Modal]
        S8 -->|Tap Node| S8_Sheet[Screen 8: Node Edit Bottom Sheet]
        S8_Sheet -->|Edit Details| S9
    end

    subgraph Reports Flows
        TAB3 -->|Sub-tab: Categories| S11[Screen 11: Donut & Drill-down]
        TAB3 -->|Sub-tab: Trends| S12[Screen 12: Spending Trends]
        S11 -->|Tap 'View Transactions'| S13[Screen 13: Filtered Ledger]
    end

    subgraph Settings Flows
        TAB4 -->|Appearance -> Theme| S15[Screen 15: Theme Picker]
        TAB4 -->|Data & Backup| S16[Screen 16: Backup & Restore]
    end
```

---

## 6. Complete 16-Screen Specifications (In Real First-Open Order)

Every screen specification includes exact visual structure, material layer definitions, realistic August 2026 dummy data, and interactive triggers.

---

### SCREEN 1 — Calendar Home: Month View
*(App Entry Point / Primary Tab. Establishes the calendar grid, heatmap logic, FAB, and Liquid Glass tab bar.)*

```
+-----------------------------------------------------------------------+
|  August 2026                             [ 🔍 Search ]  [ ⚙️ Settings ]|
|                                                                       |
|  [ ( Month )               |               Week                   ]   |
|                                                                       |
|  +-----------------------------------------------------------------+  |
|  | WEEKLY BUDGET (AUG 10 - 16)                $485.00 / $750.00    |  |
|  | [===========================>           ] 64% (On Track)        |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|   M       T       W       T       F       S       S                   |
|  +-----+ +-----+ +-----+ +-----+ +-----+ +-----+ +-----+              |
|  | 27  | | 28  | | 29  | | 30  | | 31  | | 01  | | 02  |              |
|  |     | |     | |     | |     | |     | | $45 | | $12 |              |
|  +-----+ +-----+ +-----+ +-----+ +-----+ +-----+ +-----+              |
|  | 03  | | 04  | | 05  | | 06  | | 07  | | 08  | | 09  |              |
|  | $85 | | $12 | | ⭕  | | $120| | $40 | | $210| | $30 |              |
|  +-----+ +-----+ +-----+ +-----+ +-----+ +-----+ +-----+              |
|  | 10  | | 11  | | 12  | | 13  | | 14* | | 15  | | 16  |              |
|  | $65 | | $40 | | $95 | | $20 | | $142| |     | |     |              |
|  +-----+ +-----+ +-----+ +-----+ +-----+ +-----+ +-----+              |
|                                                                       |
|  [Heatmap Legend: (Mint <$60) (Amber $60-$150) (Coral >$150)]         |
|                                                                       |
|                                         (( + )) Floating Glass FAB    |
|  ===================================================================  |
|  [ (📅 Calendar) ]   [ 🗂️ Categories ]   [ 📊 Reports ]   [ ⚙️ Settings ] |
+-----------------------------------------------------------------------+
```

* **Header (Flat Content Layer):** Static title "August 2026" (28px Semibold), search icon, and settings shortcut icon.
* **Segmented Control:** Centered iOS pill toggle between `[ Month (Active) | Week ]`.
* **Weekly Budget Card (Flat Card):** Progress bar indicating weekly spend velocity ($485.00 / $750.00, 64% used, pale green).
* **7-Column Calendar Grid (Flat Content Layer):**
  - 44×44pt cells with 4–6px gutters.
  - Heatmap tints: Pale Mint (`<$60`), Pale Amber (`$60–$150`), Pale Coral (`>$150`).
  - Today's marker (Aug 14): Solid accent blue ring (`#007AFF`).
  - Transaction dot: Small 4px neutral dot on days with spend.
  - Scheduled Bill badge: Hollow dotted badge (Aug 05).
* **Floating Action Button (Liquid Glass Layer):** 56×56pt circular button anchored bottom-right. Translucent accent blue with top specular highlight and white `+` icon.
* **Bottom Tab Bar (Liquid Glass Layer):** 4 tabs with "Calendar" highlighted in `#007AFF`.

---

### SCREEN 2 — Calendar Home: Week View
*(One tap away from Screen 1 via the Segmented Control toggle.)*

```
+-----------------------------------------------------------------------+
|  August 2026                             [ 🔍 Search ]  [ ⚙️ Settings ]|
|                                                                       |
|  [ Month                   |               ( Week )               ]   |
|                                                                       |
|  < [ Aug 10 - Aug 16, 2026 ] >                                        |
|  +----+  +----+  +----+  +----+  +----+  +----+  +----+               |
|  | M  |  | T  |  | W  |  | T  |  | F* |  | S  |  | S  |               |
|  | 10 |  | 11 |  | 12 |  | 13 |  | 14 |  | 15 |  | 16 |               |
|  |$65 |  |$40 |  |$95 |  |$20 |  |$142|  | -- |  | -- |               |
|  +----+  +----+  +----+  +----+  +----+  +----+  +----+               |
|                                                                       |
|  FRIDAY, AUG 14, 2026                                TOTAL: -$142.50  |
|  +-----------------------------------------------------------------+  |
|  | ☕ Food & Dining      Blue Bottle Coffee               -$6.50   |  |
|  |    Cafes & Coffee     8:15 AM · Apple Pay                       |  |
|  |-----------------------------------------------------------------|  |
|  | 🥗 Food & Dining      Sweetgreen Salad                -$18.00   |  |
|  |    Casual Lunch       12:45 PM · Card                           |  |
|  |-----------------------------------------------------------------|  |
|  | 🛍️ Shopping           Uniqlo Merino Knit             -$118.00   |  |
|  |    Apparel            5:30 PM · Card                            |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  [ + Add Expense for Friday ]                                         |
|                                         (( + )) Floating Glass FAB    |
|  ===================================================================  |
|  [ (📅 Calendar) ]   [ 🗂️ Categories ]   [ 📊 Reports ]   [ ⚙️ Settings ] |
+-----------------------------------------------------------------------+
```

* **Horizontal Week Strip (Flat Card):** 7 tall cells (44×64pt). Day 14 is highlighted with a 2px `#007AFF` accent border.
* **Selected Day Detail Section (Flat Grouped-List Card):**
  - Section label: `FRIDAY, AUG 14, 2026` left, `TOTAL: -$142.50` right (tabular).
  - 3 transaction rows with 1.5px icon badges, category/sub-category two-line layout, and tabular amounts.
* **Secondary CTA:** Outlined flat button `[ + Add Expense for Friday ]`.

---

### SCREEN 3 — Day Detail Bottom Sheet
*(Triggered by tapping any date on Screen 1's Month View. Demonstrates Liquid Glass overlay.)*

```
+-----------------------------------------------------------------------+
|  [ Dimmed & Blurred Month Calendar Grid Scrim (35% Opacity) ]        |
|                                                                       |
|  /==================== LIQUID GLASS BOTTOM SHEET ===================\  |
|  |                        --- [ Drag Handle ] ---                   |  |
|  |                                                                  |  |
|  |  Friday, August 14                         -$142.50 Total        |  |
|  |  ● Daily Status: Within Burn Velocity ($79.03 target)            |  |
|  |                                                                  |  |
|  |  +--- FLAT TRANSACTION CARD (Solid White on Glass) ------------+ |  |
|  |  | ☕ Cafes & Coffee       Blue Bottle Coffee           -$6.50 | |  |
|  |  |    Food & Dining        8:15 AM · Debit Card                | |  |
|  |  |-------------------------------------------------------------| |  |
|  |  | 🥗 Restaurants          Sweetgreen Salad            -$18.00 | |  |
|  |  |    Food & Dining        12:45 PM · Apple Pay                | |  |
|  |  |-------------------------------------------------------------| |  |
|  |  | 🛍️ Clothing             Uniqlo Merino Sweater      -$118.00 | |  |
|  |  |    Shopping             5:30 PM · Credit Card               | |  |
|  |  +-------------------------------------------------------------+ |  |
|  |                                                                  |  |
|  |  [  + Add Expense for this Day  ]  <-- Solid System Blue Button  |  |
|  \==================================================================/  |
+-----------------------------------------------------------------------+
```

* **Overlay Scrim:** 35% black scrim with soft background blur on the underlying month calendar.
* **Sheet Container (Liquid Glass Layer):** 28px top rounded corners, specular top highlight, 80% background refraction.
* **Inner List Container (Flat Content Layer):** Solid `#FFFFFF` card with 1px border `#E5E5EA` ensuring sharp, uncompromised legibility for financial records.
* **Swipe Actions:** Swiping left on any row reveals flat `[ Edit ]` (gray) and `[ Delete ]` (pale red) action buttons.
* **Primary Pinned CTA:** Full-width `#007AFF` button `[ + Add Expense for this Day ]`.

---

### SCREEN 4 — Add Expense: Step 1 (Amount + Parent Category)
*(Triggered by tapping the FAB or "+ Add Expense" from Screen 3. Full-screen modal.)*

```
+-----------------------------------------------------------------------+
|  Cancel                       Step 1 of 2                        Next |
|                                                                       |
|                              $ 24.50                                  |
|                     [ 📅 Date: Today, Aug 14 v ]                      |
|                                                                       |
|  SELECT PARENT CATEGORY:                                              |
|  +---------+   +---------+   +---------+   +---------+   +---------+  |
|  |  (☕)   |   |  (🚗)   |   |  (🏠)   |   |  (🛍️)   |   |   (+)   |  |
|  |  Food*  |   | Transit |   | Housing |   |Shopping |   |  + New  |  |
|  +---------+   +---------+   +---------+   +---------+   +---------+  |
|  (*Selected: 2px #007AFF Border Ring + Tint)                          |
|                                                                       |
|  NUMERIC KEYPAD (Flat, Tactile):                                      |
|  +-------------------+-------------------+-------------------+        |
|  |         1         |         2         |         3         |        |
|  +-------------------+-------------------+-------------------+        |
|  |         4         |         5         |         6         |        |
|  +-------------------+-------------------+-------------------+        |
|  |         7         |         8         |         9         |        |
|  +-------------------+-------------------+-------------------+        |
|  |         .         |         0         |         ⌫         |        |
|  +-------------------+-------------------+-------------------+        |
|                                                                       |
|  [ Next: Select Sub-Category -> ]                                     |
+-----------------------------------------------------------------------+
```

* **Nav Bar (Flat Content Layer):** `Cancel` (left), `Step 1 of 2` (center caption), `Next` (right).
* **Amount Display:** Large 48px Bold tabular numerals (`$24.50`) with an interactive Date Pill selector below.
* **Parent Category Tiles:** Horizontally scrollable row of 80×80pt flat rounded cards. Selected tile displays a 2px `#007AFF` ring and pale background tint.
* **Flat Numeric Keypad:** Large touch targets (min 56pt height) with clean 1px borders and integer cent math.

---

### SCREEN 5 — Add Expense: Step 2 (Sub-Category Chips & Details)
*(Immediately follows Screen 4 upon selecting a parent category and tapping Next.)*

```
+-----------------------------------------------------------------------+
|  < Back                       Step 2 of 2                        Save |
|                                                                       |
|  CONFIRMED CONTEXT:                                                   |
|  [ $24.50 ]   [ ☕ Food & Dining ]   [ 📅 Aug 14, 2026 ]               |
|                                                                       |
|  SUB-CATEGORY (Required):                                             |
|  ( (☕ Cafes & Coffee*) )   ( 🥗 Casual Dining )   ( 🛒 Groceries )    |
|  ( 🥡 Takeout/Delivery )    ( 🍸 Bars & Nightlife) ( + New Sub-Cat )  |
|  (*Selected: Solid #007AFF Pill with White Text)                      |
|                                                                       |
|  DETAILS (Optional):                                                  |
|  +-----------------------------------------------------------------+  |
|  | Add Note: [ Morning pour-over coffee                           ]|  |
|  |-----------------------------------------------------------------|  |
|  | Attach Receipt: [ 📷 Take Photo or Choose File                ]|  |
|  |-----------------------------------------------------------------|  |
|  | Recurring: [ ( ) Set as Weekly/Monthly Bill                   ]|  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  [  Save Expense  ]  <-- Solid Accent Blue Button (50pt Height)      |
+-----------------------------------------------------------------------+
```

* **Context Summary Strip (Flat Card):** Compact summary showing Amount ($24.50), Parent Category (Food & Dining), and Date (Aug 14).
* **Sub-Category Chips:** Pill-shaped selector chips. Selected item ("Cafes & Coffee") is filled with solid `#007AFF` and white text; unselected chips have 1px borders.
* **Grouped Form Card (Flat Card):** Optional text note field, receipt attachment row, and recurring toggle.
* **Save CTA:** Primary solid blue button saving to IndexedDB as `2450` integer cents and returning to the Calendar.

---

### SCREEN 6 — Recurring Bill Detail Sheet
*(Triggered by tapping a scheduled bill badge on the calendar, e.g., Aug 05.)*

```
+-----------------------------------------------------------------------+
|  [ Dimmed Calendar Month Scrim ]                                      |
|                                                                       |
|  /==================== LIQUID GLASS BOTTOM SHEET ===================\  |
|  |                        --- [ Drag Handle ] ---                   |  |
|  |                                                                  |  |
|  |               (( 🏠 )) Fiber Internet Subscription               |  |
|  |               Housing & Utilities · Monthly Bill                 |  |
|  |                                                                  |  |
|  |                             $ 79.99                              |  |
|  |                    Due: Wednesday, Aug 05, 2026                  |  |
|  |                                                                  |  |
|  |  +--- BILL METADATA (Flat Card on Glass) ----------------------+ |  |
|  |  | Status:            [ Upcoming (Scheduled) ]                 | |  |
|  |  | Repeats:           Monthly on the 5th                       | |  |
|  |  | Auto-Pay:          Active (Visa ending in 4242)             | |  |
|  |  +-------------------------------------------------------------+ |  |
|  |                                                                  |  |
|  |  [  Mark as Paid  ]  <-- Solid Primary Blue Button               |  |
|  |  [  Reschedule Bill  ]  <-- Outlined Secondary Button            |  |
|  |  Delete this recurring bill  <-- Quiet Destructive Text Link     |  |
|  \==================================================================/  |
+-----------------------------------------------------------------------+
```

* **Sheet Height:** ~50% screen height with full Liquid Glass material.
* **Bill Header:** Centered category icon badge, bill title, and large tabular amount ($79.99).
* **Metadata Card (Flat Content Layer):** Status pill ("Upcoming"), recurrence interval ("Monthly on the 5th"), and payment method.
* **Actions:** `[ Mark as Paid ]` (solid blue), `[ Reschedule Bill ]` (outlined), and `Delete this recurring bill` (quiet text link).

---

### SCREEN 7 — Category Manager (List View)
*(Accessed via Tab 2 "Categories" in the bottom tab bar.)*

```
+-----------------------------------------------------------------------+
|  Categories                              [ 🌳 Tree View ]  [ (+) Add ]|
|                                                                       |
|  [ 🔍 Search categories...                                        ]   |
|                                                                       |
|  PARENT CATEGORIES (6)                                                |
|  +-----------------------------------------------------------------+  |
|  | ▼ 🍕 Food & Dining (4 sub-categories)          $850.00 / $1,000 |  |
|  |   [=============================>      ] 85% (Safe)             |  |
|  |                                                                 |  |
|  |   • 🛒 Groceries            $520.00 / $600.00 [=========>     ] |  |
|  |   • 🍽️ Restaurants          $210.00 / $250.00 [========>      ] |  |
|  |   • ☕ Cafes & Coffee        $65.00 / $50.00  [============>! ] |  |
|  |     (Alert: Over budget by $15.00 - Pale Coral Bar)             |  |
|  |   • 🥡 Delivery & Takeout   $55.00 / $100.00  [=====>         ] |  |
|  +-----------------------------------------------------------------+  |
|  +-----------------------------------------------------------------+  |
|  | ▶ 🚗 Transportation (4 sub-categories)         $340.00 / $450   |  |
|  |   [=======================>            ] 75% (Safe)             |  |
|  +-----------------------------------------------------------------+  |
|  +-----------------------------------------------------------------+  |
|  | ▶ 🏠 Housing & Living (2 sub-categories)       $1,650.00 / $1,700|  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  ===================================================================  |
|  [ 📅 Calendar ]   [ (🗂️ Categories) ]   [ 📊 Reports ]   [ ⚙️ Settings ] |
+-----------------------------------------------------------------------+
```

* **Header (Flat Content Layer):** "Categories" title, Tree View switcher button (leads to Screen 8), and `+` button (leads to Screen 9).
* **Search Bar:** iOS-style search input with glass-clear icon.
* **Grouped Parent Cards (Flat Content Layer):**
  - First card expanded: Food & Dining ($850 / $1,000 budget, 85%).
  - Shows 4 indented sub-category rows with progress bars.
  - "Cafes & Coffee" displays an over-budget indicator ($65 spent vs $50 cap) in pale coral red.
* **Bottom Tab Bar (Liquid Glass Layer):** "Categories" active in `#007AFF`.

---

### SCREEN 8 — Category Tree Graph (Spatial Org-Chart Canvas)
*(Accessed via the "Tree View" toggle on Screen 7. Shows 2D spatial canvas & Liquid Glass edit sheet.)*

```
+-----------------------------------------------------------------------+
|  < Categories        Category Tree Canvas         [ List View ] [ + ] |
|  6 Parent Categories · 22 Sub-Categories           [ - Zoom: 100% + ] |
|                                                                       |
|  SPATIAL 2D CANVAS (100% Flat Content Layer, Pannable):               |
|                                                                       |
|  +-------------------+                     +-------------------+      |
|  | 🍕 Food & Dining  |                     | 🚗 Transportation |      |
|  | $850 / $1,000 cap |                     | $340 / $450 cap   |      |
|  +---------+---------+                     +---------+---------+      |
|            | (Active Blue Spline)                    | (Gray Spline)  |
|      +-----+-----+-----+                       +-----+-----+          |
|      |           |     |                       |           |          |
|  +---+---+   +---+---+ +---+---+           +---+---+   +---+---+      |
|  |Grocer.|   |Restau.| |Cafes* |           | Fuel  |   |Transit|      |
|  | $520  |   | $210  | |  $65  |           | $180  |   | $160  |      |
|  +-------+   +-------+ +-------+           +-------+   +-------+      |
|  (*Node Selected: 2px #007AFF Border Ring + Active Blue Spline Line)  |
|                                                                       |
|  /==================== LIQUID GLASS EDIT SHEET =====================\  |
|  |                        --- [ Drag Handle ] ---                   |  |
|  |  Food & Dining › Cafes & Coffee                                  |  |
|  |  (( ☕ )) Cafes & Coffee                           Over Budget   |  |
|  |  Spent: $65.00  ·  Monthly Budget: $50.00 (130%)                 |  |
|  |  COLOR: [🟠 Orange*] [🟢 Green] [🔵 Blue] [🟣 Purple] [⚫ Gray]   |  |
|  |                                                                  |  |
|  |  [ ✏️ Edit Details ]  <-- Leads to Screen 9 (Add/Edit Modal)      |  |
|  |  Move to different parent  ·  Delete sub-category                |  |
|  \==================================================================/  |
+-----------------------------------------------------------------------+
```

* **Spatial Canvas (Flat Content Layer):**
  - **Row 1:** Flat rounded parent nodes (96×60pt) with icon badge, title, and spend/budget figures.
  - **Orthogonal Spline Lines:** 1.5px clean connector lines branching from parent nodes into child nodes.
  - **Row 2:** Flat sub-category cards (80×46pt) with category color dots.
  - **Selection State:** Tapping "Cafes & Coffee" applies a 2px `#007AFF` ring, pale blue background tint, and turns the connecting spline line blue.
* **Edit Bottom Sheet (Liquid Glass Layer):** Slides up over the dimmed canvas covering ~45% screen height. Shows breadcrumbs, icon badge, budget overage stats, color swatch picker, and action buttons.

---

### SCREEN 9 — Add/Edit Category Modal
*(Accessed via Screen 8's "Edit Details" or Screen 7's "+" button. Full-screen modal.)*

```
+-----------------------------------------------------------------------+
|  Cancel                      Edit Category                       Save |
|                                                                       |
|                           +---------------+                           |
|                           |    (( ☕ ))   |  <-- Live Icon Preview   |
|                           +---------------+                           |
|                                                                       |
|  CATEGORY DETAILS:                                                    |
|  +-----------------------------------------------------------------+  |
|  | Category Name:  [ Cafes & Coffee                               ]|  |
|  |-----------------------------------------------------------------|  |
|  | Parent Branch:  [ Food & Dining                               v]|  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  ACCENT COLOR:                                                        |
|  (🟠 Orange*)   (🟢 Green)   (🔵 Blue)   (🟣 Purple)   (⚪ Gray)      |
|                                                                       |
|  ICON SELECTION (Stroke 1.5px):                                       |
|  +----+  +----+  +----+  +----+  +----+  +----+  +----+  +----+       |
|  | ☕*|  | 🍕 |  | 🍔 |  | 🥗 |  | 🍷 |  | 🍸 |  | 🛒 |  | 🥐 |       |
|  +----+  +----+  +----+  +----+  +----+  +----+  +----+  +----+       |
|                                                                       |
|  MONTHLY BUDGET ALLOCATION:                                           |
|  +-----------------------------------------------------------------+  |
|  | Monthly Cap:    [ $ 50.00                                      ]|  |
|  | Parent Rollup:  Food & Dining Total Cap: $1,000.00              |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  [ 🗑️ Delete Sub-Category ]  <-- Destructive Red Button               |
+-----------------------------------------------------------------------+
```

* **Header:** `Cancel` (left), `Edit Category` (center), `Save` (right).
* **Live Preview Badge:** 64×64pt circular badge updating dynamically as color and icon selections change.
* **Input Fields (Flat Card):** Category Name input and Parent Category selector dropdown.
* **Icon & Color Pickers:** Single-line stroke icon grid and circular palette swatches.
* **Hare-Niemeyer Remainder Math:** Validates that sub-category budget caps roll up accurately into parent category totals without rounding drift.

---

### SCREEN 10 — Monthly Report: Overview
*(Accessed via Tab 3 "Reports" in the bottom tab bar. Primary financial health hub.)*

```
+-----------------------------------------------------------------------+
|  Reports                         < [ August 2026 ] >     [ 📤 Export ]|
|                                                                       |
|  [ ( Overview )            |       Categories       |     Trends    ] |
|                                                                       |
|  NET SAVINGS RATE (HERO CARD):                                        |
|  +-----------------------------------------------------------------+  |
|  | Net Savings Rate:  +34.4%  ▲ (+2.1% vs July)                    |  |
|  | Total Inflow:      $5,200.00                                    |  |
|  | Total Outflow:     $3,410.00                                    |  |
|  | [=============================>               ] 65.6% Outflow   |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  KEY VELOCITY KPIS:                                                   |
|  +-------------------------------+ +-------------------------------+  |
|  | DAILY AVERAGE BURN            | | HIGHEST SPENDING DAY          |  |
|  | $110.00 / day                 | | Aug 08: $210.00 (Dining)      |  |
|  | On track with $112.90 cap     | | 4 transactions logged         |  |
|  +-------------------------------+ +-------------------------------+  |
|                                                                       |
|  TOP 3 SPENDING CATEGORIES:                                           |
|  +-----------------------------------------------------------------+  |
|  | 1. 🏠 Housing & Living        $1,650.00 (48.4%)                 |  |
|  | 2. 🍕 Food & Dining           $850.00   (24.9%)                 |  |
|  | 3. 🚗 Transportation          $340.00   (10.0%)                 |  |
|  |                                                                 |  |
|  | View Full Category Breakdown ->  (Leads to Screen 11)           |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  ===================================================================  |
|  [ 📅 Calendar ]   [ 🗂️ Categories ]   [ (📊 Reports) ]   [ ⚙️ Settings ] |
+-----------------------------------------------------------------------+
```

* **Header:** Month selector pills (`August 2026`) and client-side PDF/CSV Export button.
* **Sub-Nav Segmented Control:** `[ Overview (Active) | Categories | Trends ]`.
* **Hero KPI Card (Flat 16px Radius):** Net Savings Rate (+34.4%), Inflow ($5,200.00), Outflow ($3,410.00), and proportional dual-segment bar.
* **2-Column Stat Cards:** Daily Average Burn ($110.00/day) and Peak Spending Day (Aug 08).
* **Top Categories Card:** Summary rows with direct link `View Full Category Breakdown ->`.

---

### SCREEN 11 — Monthly Report: Categories (Donut + Drill-Down)
*(Accessed via the "Categories" sub-tab on Screen 10 or clicking "View Full Breakdown".)*

```
+-----------------------------------------------------------------------+
|  Reports                         < [ August 2026 ] >     [ 📤 Export ]|
|                                                                       |
|  [ Overview                |      ( Categories )    |     Trends    ] |
|                                                                       |
|  SPENDING DISTRIBUTION DONUT (Flat Card):                             |
|  +-----------------------------------------------------------------+  |
|  |                     (( (  $3,410.00  ) ))                       |  |
|  |                       Total Outflow                             |  |
|  |                                                                 |  |
|  |  • 🏠 Housing (48%)  • 🍕 Food (25%)*  • 🚗 Transit (10%)        |  |
|  |  • 🛍️ Shopping (9%)  • 🎭 Fun (5%)     • 💊 Health (3%)          |  |
|  +-----------------------------------------------------------------+  |
|  (*Selected Segment: Food & Dining pulled out 4px)                    |
|                                                                       |
|  SUB-CATEGORY DRILL-DOWN: FOOD & DINING ($850.00)                     |
|  +-----------------------------------------------------------------+  |
|  | 🛒 Groceries            $520.00 (61.2%) [====================> ]|  |
|  | 🍽️ Restaurants          $210.00 (24.7%) [========>             ]|  |
|  | ☕ Cafes & Coffee        $65.00  (7.6%)  [===>                  ]|  |
|  | 🥡 Delivery & Takeout   $55.00  (6.5%)  [==>                   ]|  |
|  |                                                                 |  |
|  | View Filtered Transactions (18) ->  (Leads to Screen 13)         |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  ===================================================================  |
|  [ 📅 Calendar ]   [ 🗂️ Categories ]   [ (📊 Reports) ]   [ ⚙️ Settings ] |
+-----------------------------------------------------------------------+
```

* **Interactive Donut Card (Flat Content Layer):** Muted multi-hue SVG donut chart with total spend in the center ($3,410.00). Selecting the Food & Dining segment pulls the slice outward.
* **Sub-Category Drill-Down Card:** Dynamic breakdown showing Groceries ($520.00), Restaurants ($210.00), Cafes ($65.00), and Delivery ($55.00).
* **Ledger Link:** `View Filtered Transactions (18) ->` navigating directly to Screen 13.

---

### SCREEN 12 — Monthly Report: Trends
*(Accessed via the "Trends" sub-tab on Screen 10/11.)*

```
+-----------------------------------------------------------------------+
|  Reports                         < [ August 2026 ] >     [ 📤 Export ]|
|                                                                       |
|  [ Overview                |       Categories       |   ( Trends )  ] |
|                                                                       |
|  WEEKDAY VS WEEKEND VELOCITY:                                         |
|  +-----------------------------------------------------------------+  |
|  | Weekday Avg (Mon-Thu):  $85.00 / day  [===============>        ]|  |
|  | Weekend Avg (Fri-Sun):  $175.00 / day [=======================>]|  |
|  | Insight: Weekend spending surges by +105% (driven by Dining).    |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  DAILY SPENDING VELOCITY (7-BAR CHART):                               |
|  +-----------------------------------------------------------------+  |
|  | $250 |                     ||                                   |  |
|  | $150 |             ||      ||                                   |  |
|  |  $50 |     ||  ||  ||  ||  ||  ||  -- Average ($110.00)         |  |
|  |      +---+---+---+---+---+---+---+                              |  |
|  |        M   T   W   T   F   S*  S   (*Peak: Saturday Aug 08)     |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  MONTH-OVER-MONTH (MOM) COMPARISON:                                   |
|  +-----------------------------------------------------------------+  |
|  | 🍕 Food & Dining:       $850 vs $780 last mo   (+8.9% ▲ Coral)  |  |
|  | 🚗 Transportation:      $340 vs $390 last mo   (-12.8% ▼ Mint)  |  |
|  | 🏠 Housing:             $1,650 vs $1,650       (0.0% Flat)      |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  ===================================================================  |
|  [ 📅 Calendar ]   [ 🗂️ Categories ]   [ (📊 Reports) ]   [ ⚙️ Settings ] |
+-----------------------------------------------------------------------+
```

* **Weekday vs. Weekend Card (Flat Card):** Proportional comparison bars ($85/day weekday vs. $175/day weekend) with factual insight text.
* **7-Day Velocity Chart:** SVG bar chart showing daily burn patterns with average reference gridline ($110.00).
* **Month-over-Month Delta Card:** Category comparisons with budget-health trend badges (pale green for reductions, pale coral for increases).

---

### SCREEN 13 — Filtered Transaction Ledger
*(Accessed via "View Transactions" from Screen 11. Full-screen drill-down ledger.)*

```
+-----------------------------------------------------------------------+
|  < Reports                 Transactions                [ ⚡ Filter ]  |
|                                                                       |
|  ACTIVE FILTERS:                                                      |
|  [ (x) Food & Dining ]  [ (x) August 2026 ]   18 Records · $850.00    |
|                                                                       |
|  FRIDAY, AUGUST 14, 2026                                    -$24.50   |
|  +-----------------------------------------------------------------+  |
|  | ☕ Cafes & Coffee      Blue Bottle Coffee               -$6.50  |  |
|  | 🥗 Restaurants        Sweetgreen Salad                -$18.00  |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  SATURDAY, AUGUST 08, 2026                                 -$140.00   |
|  +-----------------------------------------------------------------+  |
|  | 🍽️ Restaurants        Gramercy Tavern Tasting        -$140.00  |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  TUESDAY, AUGUST 04, 2026                                   -$52.00   |
|  +-----------------------------------------------------------------+  |
|  | 🛒 Groceries          Trader Joe's Weekly Run         -$52.00  |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  (Scrollable List - Tab Bar Hidden on Sub-Screen)                     |
+-----------------------------------------------------------------------+
```

* **Header:** Back button `< Reports`, Title `Transactions`, and Filter action button.
* **Filter Chips Row:** Dismissible filter pills (`[x] Food & Dining`, `[x] August 2026`) with record count and total sum.
* **Date-Grouped Transaction Cards (Flat Content Layer):** iOS Mail-style sticky date headers with clean, grouped rows.
* **Tab Bar:** Hidden on this sub-screen to maximize vertical scrolling space.

---

### SCREEN 14 — Settings Home
*(Accessed via Tab 4 "Settings" in the bottom tab bar.)*

```
+-----------------------------------------------------------------------+
|  Settings                                                             |
|                                                                       |
|  USER DATA & PROFILE                                                  |
|  +-----------------------------------------------------------------+  |
|  | (( 👤 )) AuraSpend Local Vault                  [ 100% Offline ]|  |
|  |          342 Transactions · 22 Categories · IndexedDB           |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  APPEARANCE                                                           |
|  +-----------------------------------------------------------------+  |
|  | 🎨 Theme                          Light Mode (System)         > |  |
|  | 🪟 Liquid Glass Navigation         Enabled                     > |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  DATA & BACKUP                                                        |
|  +-----------------------------------------------------------------+  |
|  | 🛡️ Backup & Restore (JSON)         Last snapshot: Today 2:15AM > |  |
|  | 📄 Export Financial Report        PDF / CSV                   > |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  PREFERENCES                                                           |
|  +-----------------------------------------------------------------+  |
|  | 💲 Primary Currency               USD ($)                     > |  |
|  | 📅 Week Starts On                 Monday                      > |  |
|  | 🔒 Privacy Shield (Mask Amounts)  [ Toggle: OFF ]               |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  ===================================================================  |
|  [ 📅 Calendar ]   [ 🗂️ Categories ]   [ 📊 Reports ]   [ (⚙️ Settings) ] |
+-----------------------------------------------------------------------+
```

* **Header (Flat Content Layer):** Large title "Settings" (28px Semibold).
* **Data Summary Card:** Visual badge displaying offline IndexedDB status, transaction count, and category count.
* **iOS Grouped-List Sections:** Grouped sections with colored icon badges:
  - **Appearance:** Theme Selector (leads to Screen 15), Glass navigation settings.
  - **Data & Backup:** Backup & Restore (leads to Screen 16), Export PDF/CSV.
  - **Preferences:** Primary Currency, Start of Week, Privacy Shield toggle.
* **Bottom Tab Bar (Liquid Glass Layer):** "Settings" active in `#007AFF`.

---

### SCREEN 15 — Theme Picker Sub-Screen
*(Accessed via Settings -> Appearance -> Theme.)*

```
+-----------------------------------------------------------------------+
|  < Settings                         Theme                             |
|                                                                       |
|  SELECT INTERFACE THEME:                                              |
|                                                                       |
|  +-----------------------------+   +-----------------------------+    |
|  | +-------------------------+ |   | +-------------------------+ |    |
|  | | [Aug 2026]              | |   | | [Aug 2026]              | |    |
|  | | 01  02  03  04  05      | |   | | 01  02  03  04  05      | |    |
|  | | $45 $12 $85             | |   | | $45 $12 $85             | |    |
|  | | ======================= | |   | | ======================= | |    |
|  | | [📅] [🗂️] [📊] [⚙️]       | |   | | [📅] [🗂️] [📊] [⚙️]       | |    |
|  | +-------------------------+ |   | +-------------------------+ |    |
|  | (*) Light Mode (Default)    |   | ( ) Dark Mode (OLED Pure)   |    |
|  | Crisp #F2F2F7 & White Cards |   | Deep #0A0A0A & Black Cards  |    |
|  +-----------------------------+   +-----------------------------+    |
|  (*Active: 2px #007AFF Ring + Checkmark Badge)                        |
|                                                                       |
|  ACCESSIBILITY & DISPLAY:                                             |
|  +-----------------------------------------------------------------+  |
|  | Match iOS System Appearance                 [ Toggle: ON  ]     |  |
|  | Reduce Motion & Transparency                [ Toggle: OFF ]     |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  Caption: Dark mode optimizes battery consumption on OLED displays.   |
|  (Sub-screen: Instant apply, Tab Bar Hidden)                          |
+-----------------------------------------------------------------------+
```

* **Header:** Back button `< Settings` and title `Theme`.
* **Visual Theme Cards:** Two realistic miniature renders of the Calendar Home screen:
  - *Light Mode:* `#F2F2F7` canvas, `#FFFFFF` cards, `#007AFF` accent, white glass bar.
  - *Dark Mode:* `#0A0A0A` canvas, `#1C1C1E` cards, `#0A84FF` accent, dark glass bar.
* **Instant Application:** Tapping a card immediately switches the theme CSS variables without requiring a confirmation button.

---

### SCREEN 16 — Backup & Restore Sub-Screen
*(Accessed via Settings -> Data & Backup -> Backup & Restore.)*

```
+-----------------------------------------------------------------------+
|  < Settings                   Backup & Restore                        |
|                                                                       |
|  VAULT STATUS HERO CARD:                                              |
|  +-----------------------------------------------------------------+  |
|  | (( 🛡️ )) Your data is safe and stored locally on this device.   |  |
|  |          Last Auto-Snapshot: Today, 2:15 AM (IndexedDB)         |  |
|  |          Total Records: 342 Transactions, 22 Categories         |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  CREATE BACKUP SNAPSHOT:                                              |
|  +-----------------------------------------------------------------+  |
|  | 📥 Download Encrypted Backup File (.json)                      > |  |
|  | 📊 Export All Transactions as CSV                              > |  |
|  +-----------------------------------------------------------------+  |
|                                                                       |
|  RESTORE DATA:                                                        |
|  +-----------------------------------------------------------------+  |
|  | 📤 Restore from Backup File (.json)                            > |  |
|  +-----------------------------------------------------------------+  |
|  Caption: Restoring validates the schema before importing. Existing    |
|  records will be safely merged or replaced based on your selection.   |
|                                                                       |
|  (Sub-screen: Tab Bar Hidden)                                         |
+-----------------------------------------------------------------------+
```

* **Status Hero Card:** Shield icon with verification that the local database is persistent via `navigator.storage.persist()`.
* **Backup Action Rows:** One-tap triggers to download `.json` snapshot or `.csv` export.
* **Schema-Validated Restore:** Restores JSON backup with validation before executing data insertion into Dexie.js.

---

## 7. Cross-Screen Consistency & Engineering Rules

To ensure 100% architectural and visual integrity, all screens must strictly adhere to these 10 invariants:

1. **Uniform Liquid Glass Bar:** The 4-tab bottom navigation bar must render with identical dimensions, specular rims, and refractive blur on Screens 1, 2, 7, 8, 10, 11, 12, and 14.
2. **Identical Overlay Sheets:** The modal sheets on Screens 3, 6, and 8 must share the exact same top corner radius (28px), drag handle, 35% black scrim, and optical refraction.
3. **No Glass on Content:** Flat content cards (transaction lists, form inputs, tree nodes, donut charts) must **never** borrow glass, blur, or transparency.
4. **Uniform Row Anatomy:** Every transaction row across Screens 2, 3, 5, and 13 must follow the exact structure: `[1.5px Stroke Icon Badge] -> [Two-Line Title & Subtitle] -> [Tabular Amount]`.
5. **Standard Grouped-List Pattern:** All grouped lists (Screens 7, 9, 14, 16) must use `#FFFFFF` cards, 1px `#E5E5EA` borders, inset hairlines, and 13px uppercase section headers.
6. **Cohesive Category Badges:** Category nodes across Screens 4, 7, 8, and 9 must share the same icon badge logic (pale circular background + 1.5px stroke icon).
7. **Single Accent Color:** System Blue (`#007AFF` light / `#0A84FF` dark) is the exclusive accent for interactive highlights and primary buttons.
8. **Budget Health Color Discipline:** Pale Green, Amber, and Coral are restricted exclusively to calendar heatmap cells, budget progress bars, and trend delta indicators.
9. **Dummy Data Coherency:** All mock data reflects a single fictional user's **August 2026** financials across all 16 screens ($5,200 Inflow, $3,410 Outflow, $850 Food & Dining spend).
10. **Integer Cents Precision:** All financial figures are stored and processed strictly as integer cents (`$24.50` = `2450` cents) using exact math algorithms to prevent floating-point drift.

*P0 amendments (A17, 2026-10-06 — additive, v3.0 rules above unchanged for legacy themes):*

11. **Shared Content Clearance:** every route scroll container uses one bottom inset (`--content-clearance: 8rem` + safe-area, `.pb-content-clearance`) clearing the fixed tab bar + FAB, so the last content ends above fixed chrome on every screen.
12. **Accent Roles (v2 themes only):** fills use `--accent`, text/icons on surfaces use `--accent-ink`, text/icons on fills use `--on-accent`, selected backgrounds use `--accent-soft` — all WCAG AA per theme × accent. Legacy themes keep rule 7 verbatim.
13. **Haptic Triggers:** tier-1 vibration fires on keypad keys, chip/save commits, bill-paid commits, destructive confirms (bill/transaction/vault-wipe), and every FAB press — always feature-detected, silent no-op where unsupported.
