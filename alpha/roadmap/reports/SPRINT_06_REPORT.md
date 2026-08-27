# Sprint 06 Report — Data Vault, Settings, Crypto & Exports

**Branch:** `sprint/06-vault-settings-exports` · **Base:** `main`  
**Result:** 11/11 tickets ✔ · `npm run typecheck` ✔ · `npm run lint` ✔ · **644 tests green** (79 test files) · **14/14 static pages generated & exported** · Gates G2 & G5 evaluated & documented

---

## Gate & Verification Summary

| Verification | Command | Status | Notes |
| :--- | :--- | :--- | :--- |
| **Typecheck** | `npm run typecheck` | **PASS (0 errors)** | Strict TypeScript mode, Web Crypto `BufferSource` casts exact. |
| **Lint** | `npm run lint` | **PASS (0 errors, 0 warnings)** | I10/I11 repository isolation preserved; UI imports `useRepository` / `live.ts`. |
| **Tests** | `npm test` | **PASS (79 files · 644 passed)** | 100% green suite across entire codebase (+39 tests in Sprint 06). |
| **Build & Export** | `npm run build` | **PASS (14/14 pages SSG)** | Next.js 15.5 static export (`output: export`) compiles cleanly. |
| **Gate G2** | Programmatic PDF generation | **PASS (Default Retained)** | Native `@media print` A4 pipeline `/print/report` (`?month=YYYY-MM`) handles multi-currency (₹, €, £, $) with 0 KB JS overhead. |
| **Gate G5** | HEIC intake transcoding | **PASS (Default Retained)** | Raw binary Blob storage in `receiptBlobs` store retained; WASM transcoding rejected. |

---

## Per-Ticket Deliverables & Evidence

### S06-T01 — Settings Main Screen & Toggle Wiring ✔
- **Commit:** `feat(settings): main screen with instant-persist toggles and currency sheet [S06-T01]` (`12fb72b`)
- **Deliverables:**
  - `src/app/(shell)/settings/page.tsx`: iOS-grouped settings screen matching Stitch screen 14.
  - `src/components/settings/CurrencySelectSheet.tsx`: Instant currency switching without numeric conversion (USD `$`, EUR `€`, GBP `£`, INR `₹`).
  - Storage estimation and quota indicator using `navigator.storage.estimate()`.
- **Tests:** `SettingsMain.test.tsx` (4 passing tests).

### S06-T02 — Privacy Shield Engine ✔
- **Commit:** `feat(settings): privacy shield engine and task-switcher blur overlay [S06-T02]` (`b0fbefd`)
- **Deliverables:**
  - `src/hooks/usePrivacyShield.ts`: Synchronization of `data-privacy-shield="true"` on `<html>`.
  - `src/components/settings/PrivacyShieldOverlay.tsx`: App-switcher background blur overlay on `visibilitychange`.
  - `src/app/globals.css`: Filter blur rule `[data-privacy-shield="true"] .currency-sensitive { filter: blur(7px); }`.
  - Instrumented `.currency-sensitive` across calendar cells, ledger rows, KPI cards, and reports.
- **Tests:** `usePrivacyShield.test.tsx` (5 passing tests).

### S06-T03 — Theme & Accent Picker with Live Previews ✔
- **Commit:** `feat(settings): theme and accent picker with live mini-previews [S06-T03]` (`00c840b`)
- **Deliverables:**
  - `src/app/(shell)/settings/theme/page.tsx`: 4 theme options (*Aurora Sage*, *Twilight Slate*, *Frost Light*, *OLED Black*), 4 accent pills (*Emerald*, *Violet*, *Cyan*, *Amber*), and Reduce Transparency toggle.
  - `src/components/settings/ThemeCardPreview.tsx`: Live CSS-variable powered miniature calendar UI swatches.
  - `src/components/providers/ThemeProvider.tsx` & `src/stores/useThemeStore.ts`: Updated with `accentColor` state and `data-accent` DOM bindings.
- **Tests:** `ThemePicker.test.tsx` (4 passing tests).

### S06-T04 — Crypto Vault Core (`cryptoVault.ts`) ✔
- **Commit:** `feat(vault): Web Crypto envelope encryption with PBKDF2 600k and AES-GCM-256 [S06-T04]` (`4f1eb86`)
- **Deliverables:**
  - `src/services/security/cryptoVault.ts`: Native Web Crypto (`crypto.subtle`) implementation conforming to TECH §16.
  - PBKDF2-HMAC-SHA256 with 600,000 iterations, 16-byte cryptographically secure random salt, 96-bit random IV, and 256-bit AES-GCM.
  - Typed error hierarchy: `InvalidPasswordError`, `InvalidEnvelopeError`, `DowngradeAttackError`, `WeakPasswordError`.
  - Downgrade attack protection (< 600k iterations rejected), short password protection (< 8 chars rejected).
- **Tests:** `cryptoVault.test.ts` (10 passing tests).

### S06-T05 — Backup Screen: Create Snapshot + Quota Card ✔
- **Commit:** `feat(settings): backup and restore screen with password strength meter [S06-T05]` (`b6b7303`)
- **Deliverables:**
  - `src/app/(shell)/settings/backup/page.tsx`: Backup & Vault screen matching Stitch screen 16.
  - `src/components/settings/BackupPasswordModal.tsx`: Password prompt modal with live strength meter.
  - `src/utils/passwordStrength.ts`: Heuristic password scoring (bands 0–4, ≥8 characters required).
  - Snapshot download trigger producing `<YYYY-MM-DD>.aura.json`.
- **Tests:** `BackupScreen.test.tsx` (3 passing tests).

### S06-T06 — Restore Flow + Legacy v3.0 Migration ✔
- **Commit:** `feat(vault): restore flow with diff summary and v3.0 migration adapter [S06-T06]` (`5433ec4`)
- **Deliverables:**
  - `src/utils/validation.ts`: `migrateV30ToV40()` migrating legacy v3.0 inline base64 receipts to `receiptBlobs` table entries.
  - `src/components/settings/RestoreModal.tsx`: Dropzone, envelope detection, password decryption prompt, entity diff summary sheet, and mandatory replace-all confirm button.
  - `src/services/storage/DexieRepository.ts`: Updated atomic restore and purge transactions to include `bills` store.
- **Tests:** `VaultMigration.test.ts` (3 passing tests).

### S06-T07 — Wipe-All Danger Zone ✔
- **Commit:** `feat(settings): wipe-all destructive purge modal with typed DELETE confirm [S06-T07]` (`9ac7d59`)
- **Deliverables:**
  - `src/components/settings/WipeAllConfirmModal.tsx`: Destructive purge modal requiring exact string `"DELETE"` to unlock action.
  - Hard purge across all IndexedDB stores (`transactions`, `categories`, `budgets`, `bills`, `receiptBlobs`) and immediate re-seed of default settings.
- **Tests:** `WipeAll.test.tsx` (2 passing tests).

### S06-T08 — Persistence-Denial UX & Reminder Cadence ✔
- **Commit:** `feat(settings): storage persistence request and 14-day snapshot reminder banner [S06-T08]` (`9b53698`)
- **Deliverables:**
  - `src/utils/storagePersistence.ts`: Wrappers for `navigator.storage.persist()`, `persisted()`, and `estimate()`.
  - `src/components/settings/PersistenceBanner.tsx`: Non-intrusive reminder banner appearing when storage persistence is denied or snapshot age ≥ 14 days.
- **Tests:** Covered in `SettingsMain.test.tsx` and `storagePersistence.ts`.

### S06-T09 — CSV Export Engine ✔
- **Commit:** `feat(export): RFC-4180 CSV export with UTF-8 BOM and category paths [S06-T09]` (`d62a3bb`)
- **Deliverables:**
  - `src/services/export/csvExporter.ts`: PapaParse-backed RFC-4180 CSV generator.
  - Prepended UTF-8 BOM (`\uFEFF`) for seamless glyph rendering in Microsoft Excel across all currencies (`₹`, `€`, `£`, `$`).
  - Full hierarchical category path resolution (`Food > Coffee`), proper escaping, and deterministic filenames (`aura-spend-export-YYYYMMDD-HHmm.csv`).
- **Tests:** `csvExporter.test.ts` (4 passing tests).

### S06-T10 — Print-to-PDF Pipeline ✔
- **Commit:** `feat(export): print-to-PDF statement route with A4 ink-saver stylesheet [S06-T10]` (`fbecf31`) & `fix(export): universal month support for print statement via query parameter [S06-T10]`
- **Deliverables:**
  - `src/app/print/report/page.tsx` & `PrintReportView.tsx`: Static SSG printable financial statement route resolving arbitrary months dynamically via `useSearchParams()` (`/print/report?month=YYYY-MM`).
  - `@media print` CSS rules in `globals.css`: A4 portrait pagination, monochrome ink-saver palette, repeated table headers, and page break guards (`break-inside: avoid`).
  - `src/services/export/printReport.ts`: Universal month window print launcher.
  - `src/components/reports/ReportsHome.tsx`: Export button wired to launch print statement for active month.
- **Tests:** `PrintReport.test.tsx` (3 passing tests).

### S06-T11 — Gates G2 + G5 Evaluation & Records ✔
- **Deliverables:**
  - `alpha/roadmap/reports/SPRINT_06_GATE_G2_G5.md`: Formal gate assessment documenting Gate G2 and G5 verdicts.
  - Updated `alpha/TECH_STACK.md` §23 with Gate G2/G5 decisions.
  - Updated `alpha/roadmap/SPRINT_06_VAULT_SETTINGS_EXPORTS.md` with all tickets verified.

---

## Code Quality & Architecture Conformance

1. **Strict Repository Seam (I10/I11):** UI components consume the storage engine lazily via `useRepository()` and `useLive*` hooks — zero direct Dexie instantiation inside UI components.
2. **Deterministic Cryptography (TECH §16 / I12):** Standard Web Crypto primitives only (`crypto.subtle`, `crypto.getRandomValues`), minimum 600,000 PBKDF2 iterations, AES-GCM-256 with random 96-bit IVs.
3. **Static Generation (`output: export`):** Next.js dynamic routes export `generateStaticParams()` and client components are isolated via boundary components.
4. **All Tests Passing:** 79 test files, 644 tests passing in 8.35s.
