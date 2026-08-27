# Gate Evaluation Report — Gate G2 (Programmatic PDF) & Gate G5 (HEIC Intake)

**Sprint:** Sprint 06 (Vault, Settings, Backup & Exports)  
**Evaluator:** AuraSpend v4.0-alpha Architecture Team  
**Date:** 2026-08-27  
**Authority:** `alpha/PRD.md` §15 (Gates G2 & G5), `alpha/TECH_STACK.md` §14.2 & §16, `alpha/roadmap/SPRINT_06_VAULT_SETTINGS_EXPORTS.md` (S06-T11)

---

## 1. Gate G2: Programmatic PDF Generation Evaluation

### Problem & Context
PRD §15 and TECH §14.2/ADR-10 require an evidence-based assessment at Sprint 06 of whether client-side PDF binary generation (via `jspdf` / `pdfmake`) is mandatory, or if the native browser `@media print` A4 pipeline `/print/report` (query `?month=YYYY-MM`) is sufficient for all functional requirements.

### Evaluation Criteria & Findings

1. **Unicode Currency Representation (Audit #8):**
   - **Requirement:** High-fidelity rendering of multi-currency symbols (`₹`, `€`, `£`, `$`) without character corruption (mojibake).
   - **`@media print` Performance:** System typography automatically resolves native glyphs without font subsetting issues.
   - **Client-Side PDF Library Disadvantage:** Standard `jspdf` requires shipping a custom TTF font (minimum ~180–250 KB uncompressed) solely to render Unicode symbols like the Indian Rupee (`₹`), violating bundle budgets in TECH §18.

2. **Bundle & Performance Footprint:**
   - **`@media print` Footprint:** **0 KB** additional JavaScript dependencies (uses built-in Next.js App Router static SSG `/print/report` with client query resolution and browser layout engine).
   - **Library Footprint:** `jspdf` + `jspdf-autotable` adds **~85 KB gzip (~280 KB raw)** to bundle size.

3. **Mobile & Desktop OS Printing Integration:**
   - On iOS (AirPrint / Save to Files / Share), Android (Google Print / Save as PDF), and Desktop (macOS / Windows Print to PDF), `window.print()` triggers the system print dialog seamlessly.
   - Mobile PWA users can export or air-drop PDFs directly through the native sheet.

4. **Ink Saver & Layout Fidelity:**
   - Monochrome typography (`#000000` text on `#ffffff` canvas).
   - Dynamic page break controls (`break-inside: avoid;`).
   - Repeats table headers across page breaks natively.

### Verdict: PASS (Default Retained)
**Verdict:** **MAINTAIN DEFAULT (`@media print` pipeline satisfies all requirements).**  
No external PDF generation library is required. All personal finance statement and export requirements are met with zero bundle bloat and 100% native Unicode fidelity.

---

## 2. Gate G5: HEIC Image Intake Evaluation

### Problem & Context
PRD §15 and TECH §16 define Gate G5: evaluate whether incoming HEIC receipt photos (from iOS camera capture) must be transcoded client-side to JPEG/WebP via WASM or canvas, or stored as raw binary Blobs in IndexedDB `receiptBlobs`.

### Evaluation Criteria & Findings

1. **Storage Integrity & Zero Quality Loss:**
   - Storing the raw Blob preserves EXIF metadata, original sensor resolution, and exact image bytes without generation loss.
   - Invariant I13 (receipt binary separation) keeps transactions table lean; Blobs reside in dedicated `receiptBlobs` IndexedDB store.

2. **Client-Side Transcoding Overhead:**
   - Client-side HEIC decoding/transcoding without native OS support requires heavy WASM decoders (e.g. `libheif-js` at **~1.2 MB bundle weight** and significant CPU/battery drain during rapid multi-receipt logging).
   - Apple devices (the primary source of HEIC photos) decode HEIC natively in `<img>` and `<canvas>` elements.
   - On non-Apple platforms, a clean fallback badge and download link ensure full accessibility without crashing the UI.

3. **Migration & Vault Compatibility:**
   - `migrateV30ToV40` seamlessly migrates base64 data into `receiptBlobs` entries with correct MIME types (`image/heic`, `image/jpeg`, `image/png`, `image/webp`).
   - Round-trip backup encryption/decryption correctly packs and unpacks raw binary Blobs via base64 encoding inside the `.aura.json` envelope.

### Verdict: PASS (Default Retained)
**Verdict:** **MAINTAIN DEFAULT (Store raw Blobs with native decoder delegation + fallback badge).**  
No heavy WASM transcoders added. Memory and battery life preserved during capture.

---

## 3. Decisions & Actions Summary

| Gate | Scope | Status | Action |
| :--- | :--- | :--- | :--- |
| **G2** | Programmatic PDF generation | **PASS** | Default `@media print` retained; zero deps added. |
| **G5** | HEIC intake transcoding | **PASS** | Raw binary Blob storage in `receiptBlobs` retained. |
