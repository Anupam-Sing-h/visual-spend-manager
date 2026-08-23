# Sprint 06 — Data Vault, Client Crypto, In-Browser Exporters & Settings

**Sprint Goal:** Implement the iOS-style Settings Dashboard, the Theme & Accent Selector with live miniature previews, the 100% Client-Side Web Crypto AES-GCM Encrypted Backup & Restore Vault, in-browser PDF/CSV export generators, and the iOS WebKit storage eviction prevention lock.

**Target Screens & Local Prototypes:**
- **Screen 14: Settings Home** ([`stitch/screens/85324582b0cb444c962a199a393aa9b3_settings.html`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/screens/85324582b0cb444c962a199a393aa9b3_settings.html))
- **Screen 15: Theme & Accent Picker** ([`stitch/screens/fb37bd328ee14ad99736b6ace49b19a3_theme_picker.html`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/screens/fb37bd328ee14ad99736b6ace49b19a3_theme_picker.html))
- **Screen 16: Backup & Restore Vault** ([`stitch/screens/badb8cd8f717422dbfa5acbe80a426c8_backup_restore.html`](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/stitch/screens/badb8cd8f717422dbfa5acbe80a426c8_backup_restore.html))

---

## 1. Stories & Ticket Breakdown

### Story 6.1: Settings Home & Local Data Status
*Objective:* Construct the Tab 4 Settings screen with grouped iOS-style preferences and local storage status summary.

#### Ticket 6.1.1: Screen 14 — Settings Home
* **Target Files:** `src/app/(shell)/settings/page.tsx`, `src/components/settings/VaultStatusSummaryCard.tsx`, `src/components/settings/SettingsGroupCard.tsx`
* **References:** [`UI_DESIGN_SPEC.md` §6 Screen 14](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L716-L761)
* **Implementation Steps:**
  1. Header: Large static title "Settings" (28px Semibold).
  2. Data Summary Hero Card: Offline IndexedDB status pill, live transaction count (`342`), and category count (`22`).
  3. iOS Grouped Sections with 1.5px stroke Lucide icon badges:
     - **Appearance:** Theme Selector (navigates to `/settings/theme`), Liquid Glass navigation toggle.
     - **Data & Backup:** Backup & Restore (navigates to `/settings/backup`), Export Financial Report.
     - **Preferences:** Primary Currency selector, Start of Week selector (Monday/Sunday), Privacy Shield mask toggle.

---

### Story 6.2: Theme Picker & Visual Miniature Previews
*Objective:* Build the theme selection sub-screen with interactive miniature calendar cards and instant CSS token application.

#### Ticket 6.2.1: Screen 15 — Theme & Accent Picker
* **Target Files:** `src/app/(shell)/settings/theme/page.tsx`, `src/components/settings/MiniatureThemePreviewCard.tsx`
* **References:** [`UI_DESIGN_SPEC.md` §6 Screen 15](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L763-L803)
* **Implementation Steps:**
  1. Back button `< Settings` and title `Theme` (Bottom tab bar hidden on this sub-screen).
  2. Visual Theme Cards displaying realistic miniature renders of the calendar interface:
     - *Light Mode (Frost Light):* `#F2F2F7` canvas, `#FFFFFF` cards, `#007AFF` accent.
     - *Dark Mode (OLED Black):* `#0A0A0A` canvas, `#1C1C1E` cards, `#0A84FF` accent.
     - *Aurora Sage & Twilight Slate* palettes.
  3. Tapping a card immediately updates `useThemeStore` and applies the `data-theme` attribute to the document root with zero latency.
  4. Accessibility toggles: "Match iOS System Appearance" and "Reduce Transparency".

---

### Story 6.3: Client-Side Web Crypto AES-GCM Backup Vault
*Objective:* Implement client-side password encryption for JSON database snapshots and schema-validated restores.

#### Ticket 6.3.1: Screen 16 — Backup & Restore Vault
* **Target Files:** `src/app/(shell)/settings/backup/page.tsx`, `src/services/security/cryptoVault.ts`, `src/components/settings/BackupActionRow.tsx`
* **References:** [`UI_DESIGN_SPEC.md` §6 Screen 16](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L804-L840)
* **Implementation Steps:**
  1. Vault Status Hero Card with green checkmark-shield confirming `navigator.storage.persist()` state and last snapshot date.
  2. Implement `cryptoVault.ts` using Web Crypto API (`PBKDF2` key derivation, `AES-GCM` 256-bit encryption/decryption).
  3. Action rows:
     - `Download Encrypted Backup (.json)`: Prompts for password, encrypts all IndexedDB tables, and triggers file download.
     - `Restore from Backup File (.json)`: Drag-and-drop file picker, prompts for password, validates schema with Valibot, and safely replaces/merges local database.
  4. Danger Zone: `Wipe All Local Data` button requiring two-step confirmation.

---

### Story 6.4: In-Browser PDF & CSV Report Generators
*Objective:* Build 100% client-side, zero-server-dependency report generation for PDF and CSV exports.

#### Ticket 6.4.1: Client-Side PDF Report Generator (`jspdf` + `autotable`)
* **Target Files:** `src/services/export/pdfGenerator.ts`
* **Implementation Steps:**
  1. Generate formatted multi-page PDF financial report containing Month Summary KPI table, Category Breakdown, and chronologically sorted Transaction Ledger.
  2. Apply clean typography, borders, and header colors matching the active theme.

#### Ticket 6.4.2: CSV Export & Parse Engine (`papaparse`)
* **Target Files:** `src/services/export/csvExporter.ts`
* **Implementation Steps:**
  1. Implement `exportTransactionsToCsv(transactions)` downloading standard `.csv` file.
  2. Implement `parseCsvImport(file)` parsing and mapping external CSV files into AuraSpend `Transaction` entities.

#### Ticket 6.4.3: iOS Storage Eviction Lock
* **Target Files:** `src/services/storage/storageLock.ts`
* **References:** [`NEXTJS_ARCHITECTURE_SPEC.md` §3 Invariant 9](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L140-L142)
* **Implementation Steps:**
  1. On app boot, execute `if (navigator.storage && navigator.storage.persist) await navigator.storage.persist()`.
  2. Warn user if persistence is denied on Safari WebKit.

---

## 2. Sprint Acceptance Checklist
- [ ] AES-GCM encryption produces a valid encrypted JSON payload that cannot be decrypted without the password.
- [ ] Restoring an encrypted backup file successfully populates all transactions and categories into Dexie IndexedDB.
- [ ] Exporting PDF generates a downloaded `.pdf` file in $<1\text{ second}$ with zero server calls.
- [ ] Exporting CSV downloads clean tabular records.
- [ ] Safari storage eviction lock initiates on bootstrap.

---

## 3. Ready-to-Use Prompt for Next AI Chat Session

```text
You are an expert Web Crypto API, jsPDF, and client-side security engineer executing Sprint 06 for AuraSpend.
Please implement Sprint 06 following the exact specifications in:
- @roadmap/SPRINT_06_DATA_VAULT_SETTINGS_EXPORTS.md
- @UI_DESIGN_SPEC.md (Screens 14, 15, 16)
- @NEXTJS_ARCHITECTURE_SPEC.md

Implement the Settings Dashboard, the Theme Picker with miniature live previews, the Web Crypto AES-GCM 256-bit backup vault, the client-side jsPDF financial report builder, PapaParse CSV exporter, and the navigator.storage.persist() iOS lock.
```
