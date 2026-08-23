# Sprint 02 — Storage Engine, Dexie Database & Financial Math Architecture

**Sprint Goal:** Implement the complete domain data layer, strict TypeScript models, Valibot validation schemas, Dexie.js v4 IndexedDB database with compound indexes, the `IExpenseRepository` decoupled storage architecture, `currency.js` Integer Cents engine, and the **Hare-Niemeyer Largest Remainder** budget allocation algorithm.

**Target Systems:**
- Domain Types: [`NEXTJS_ARCHITECTURE_SPEC.md` §4](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L156-L248)
- Repository Contract: [`NEXTJS_ARCHITECTURE_SPEC.md` §5](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L251-L298)
- Algorithmic Specs: [`NEXTJS_ARCHITECTURE_SPEC.md` §6](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L302-L326)
- SSR Hydration Guards: [`NEXTJS_ARCHITECTURE_SPEC.md` §8](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L433-L476)

---

## 1. Stories & Ticket Breakdown

### Story 2.1: Domain Models, Strict TypeScript Contracts & Valibot Schemas
*Objective:* Establish 100% type-safe domain entities with UUIDv4 primary keys, UTC ISO strings, and Valibot validation schemas.

#### Ticket 2.1.1: TypeScript Domain Models
* **Target Files:** `src/types/models.ts`
* **References:** [`NEXTJS_ARCHITECTURE_SPEC.md` §4](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L156-L248)
* **Implementation Steps:**
  1. Define types `UUID` (string), `Cents` (integer number representing cents: `$24.50` = `2450`), and `SyncStatus`.
  2. Implement `BaseEntity` contract (`id`, `createdAt`, `updatedAt`, `isDeleted`, `syncStatus`, `version`).
  3. Define `CategoryNode`, `CategoryTreeItem`, `Transaction`, `MonthlyBudgetConfig`, `AppSettings`, and `BackupSnapshotData`.

#### Ticket 2.1.2: Valibot Validation Schemas
* **Target Files:** `src/utils/validation.ts`
* **Implementation Steps:**
  1. Implement lightweight Valibot schemas for `TransactionInputSchema` validating integer amounts $> 0$, valid date formats (`YYYY-MM-DD`), and UUID format for `categoryId`.
  2. Implement `CategoryInputSchema` validating node name length, color hex strings, and optional parent UUID.
  3. Implement `BackupSnapshotSchema` for validating JSON backup vault files prior to database restoration.

---

### Story 2.2: Dexie.js v4 IndexedDB Schema & Client Singleton Boundary
*Objective:* Setup Dexie.js v4 local database with compound indexes, monotonic schema migrations, and SSR-safe client isolation.

#### Ticket 2.2.1: Dexie Database Class & Compound Indexes
* **Target Files:** `src/services/storage/DexieDatabase.ts`
* **References:** [`NEXTJS_ARCHITECTURE_SPEC.md` §8](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L442-L476)
* **Implementation Steps:**
  1. Create `AuraSpendDatabase` extending `Dexie`.
  2. Define tables:
     - `transactions: 'id, date, categoryId, type, [date+categoryId], syncStatus'` (Compound index `[date+categoryId]` enables instant $O(1)$ filtered ledger queries).
     - `categories: 'id, parentId, orderIndex, syncStatus'`
     - `budgets: 'id, monthYear, syncStatus'`
     - `settings: 'id'`
  3. Implement `getDatabase()` client singleton throwing an explicit error if called during server rendering.

#### Ticket 2.2.2: Initial Seed Data for August 2026 Testing
* **Target Files:** `src/services/storage/seedData.ts`
* **References:** [`UI_DESIGN_SPEC.md` §7.9](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/UI_DESIGN_SPEC.md#L853)
* **Implementation Steps:**
  1. Build seed dataset reflecting coherent **August 2026** mock financials:
     - 6 Parent Categories: *Food & Dining ($1,000 budget), Transportation ($450 budget), Housing & Utilities ($1,700 budget), Shopping ($300 budget), Entertainment ($200 budget), Healthcare ($150 budget)*.
     - 22 Sub-categories (e.g., *Groceries, Restaurants, Cafes & Coffee, Delivery* under Food).
     - Sample transactions (Total Inflow: `$5,200.00`, Total Outflow: `$3,410.00`).
     - Fiber Internet recurring bill scheduled for August 05 ($79.99).

---

### Story 2.3: Storage Repository Pattern & Live Reactive Context
*Objective:* Decouple UI components from the database layer via `IExpenseRepository` and implement reactive Dexie live queries.

#### Ticket 2.3.1: `IExpenseRepository` Contract & `DexieRepository` Implementation
* **Target Files:** `src/services/storage/IExpenseRepository.ts`, `src/services/storage/DexieRepository.ts`
* **References:** [`NEXTJS_ARCHITECTURE_SPEC.md` §5](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L251-L298)
* **Implementation Steps:**
  1. Implement `IExpenseRepository` interface defining async CRUD operations for transactions, category trees, monthly budgets, settings, and backup snapshots.
  2. Implement `DexieRepository` executing queries against Dexie IndexedDB with soft-delete filtering (`where({ isDeleted: false })`).

#### Ticket 2.3.2: Storage Provider & Reactive Query Hooks
* **Target Files:** `src/components/providers/StorageProvider.tsx`, `src/hooks/useLiveTransactions.ts`, `src/hooks/useCategoryTree.ts`
* **Implementation Steps:**
  1. Build React Context `StorageProvider` injecting `IExpenseRepository` into the component tree.
  2. Create `useLiveTransactions(monthYear | date)` utilizing `dexie-react-hooks` (`useLiveQuery`) for instant reactive UI updates on data mutation.
  3. Create `useCategoryTree(monthYear)` hydrating category nodes into recursive `CategoryTreeItem` hierarchies with bottom-up spend rollups.

---

### Story 2.4: Integer Cents Engine & Hare-Niemeyer Remainder Allocation
*Objective:* Guarantee mathematical precision with zero floating-point drift and exact penny budget distributions.

#### Ticket 2.4.1: Integer Cents Currency Formatter
* **Target Files:** `src/utils/currency.ts`, `src/hooks/useFinancialMath.ts`
* **References:** [`NEXTJS_ARCHITECTURE_SPEC.md` §6.1](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L304-L310)
* **Implementation Steps:**
  1. Implement `centsToDisplayString(cents: Cents, currencySymbol?: string): string` formatting integer cents safely.
  2. Implement `dollarsToCents(amount: number | string): Cents` converting user inputs into integer cents: `Math.round(val * 100)`.
  3. Implement `formatTabularCurrency(cents: Cents)` ensuring tabular digits `tnum` compliance.

#### Ticket 2.4.2: Hare-Niemeyer (Largest Remainder) Allocation Algorithm
* **Target Files:** `src/utils/mathAllocation.ts`
* **References:** [`NEXTJS_ARCHITECTURE_SPEC.md` §6.2](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L311-L320)
* **Implementation Steps:**
  1. Implement `distributeBudgetAcrossChildren(parentCents: Cents, percentageSplits: { id: UUID; percent: number }[]): Map<UUID, Cents>`.
  2. Calculate floor allocations and remainder fractions: $\text{Remainder}_i = \text{Quota}_i - \lfloor \text{Quota}_i \rfloor$.
  3. Allocate leftover shortfall cents one by one to child nodes with the highest remainder in descending order.
  4. Guarantee invariant: $\sum \text{AllocatedFinal} \equiv \text{ParentCents}$.

---

## 2. Unit Testing & Algorithmic Verification Checklist
- [ ] **Integer Math Test:** Verify `$24.50` converts to `2450` integer cents; addition of `0.1` and `0.2` avoids floating-point `$0.30000000000000004` errors.
- [ ] **Hare-Niemeyer Test:** Splitting `$1,000.00` (100,000 cents) equally among 3 children yields `33,334`, `33,333`, and `33,333` cents ($\text{Sum} = 100,000$ cents exactly, zero loss).
- [ ] **SSR Safe Boundary Test:** Attempting to render components calling `getDatabase()` at build-time does not crash Node.js build processes.
- [ ] **Live Query Test:** Inserting a transaction via `addTransaction` updates `useLiveTransactions` listeners in $<16\text{ms}$.

---

## 3. Ready-to-Use Prompt for Next AI Chat Session

```text
You are an expert TypeScript, IndexedDB, and financial math systems engineer executing Sprint 02 for AuraSpend.
Please implement Sprint 02 following the exact specifications in:
- @roadmap/SPRINT_02_STORAGE_DATABASE_MATH.md
- @NEXTJS_ARCHITECTURE_SPEC.md (Sections 4, 5, 6, 8)
- @TECH_STACK_SPEC.md

Execute all tickets in Story 2.1, 2.2, 2.3, and 2.4 step-by-step. Build strict domain models, Dexie.js v4 schema with compound indexes, IExpenseRepository implementation, currency utilities in integer cents, and the Hare-Niemeyer Largest Remainder algorithm with automated unit test verification.
```
