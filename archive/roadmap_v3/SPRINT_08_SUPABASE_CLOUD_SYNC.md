# Sprint 08 — Supabase Hybrid Cloud Sync & Backend Extension (Phase 2)

**Sprint Goal:** Transition AuraSpend from Phase 1 (100% Offline Static SPA) into Phase 2 (Hybrid Cloud Sync), deploying Supabase PostgreSQL database tables with Row-Level Security (RLS), building the Next.js `/api/sync` Route Handler, implementing the background Outbox Sync Worker with optimistic 0ms local writes, and enabling Supabase SSR cookie authentication.

**Target References:**
- Sync Architecture Blueprint: [`NEXTJS_ARCHITECTURE_SPEC.md` §11](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L651-L686)
- Database Contracts: [`NEXTJS_ARCHITECTURE_SPEC.md` §4 & §5](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L156-L298)

---

## 1. Stories & Ticket Breakdown

### Story 8.1: Supabase PostgreSQL Schema & Security Policies
*Objective:* Create cloud PostgreSQL database tables matching the domain contracts with Row Level Security (RLS).

#### Ticket 8.1.1: PostgreSQL DDL Migration
* **Target Files:** `supabase/migrations/20260820_initial_schema.sql`
* **Implementation Steps:**
  1. Create tables with `UUID` primary keys and integer cents:
     ```sql
     CREATE TABLE categories (
       id UUID PRIMARY KEY,
       user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
       name TEXT NOT NULL,
       icon TEXT NOT NULL,
       color_hex TEXT NOT NULL,
       parent_id UUID REFERENCES categories(id) ON DELETE SET NULL,
       order_index INT NOT NULL DEFAULT 0,
       monthly_budget_cap_cents BIGINT,
       is_archived BOOLEAN DEFAULT FALSE,
       is_deleted BOOLEAN DEFAULT FALSE,
       version INT NOT NULL DEFAULT 1,
       created_at TIMESTAMPTZ DEFAULT NOW(),
       updated_at TIMESTAMPTZ DEFAULT NOW()
     );

     CREATE TABLE transactions (
       id UUID PRIMARY KEY,
       user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
       amount_cents BIGINT NOT NULL,
       type TEXT NOT NULL CHECK (type IN ('expense', 'income', 'transfer')),
       date DATE NOT NULL,
       time TIME,
       category_id UUID REFERENCES categories(id) ON DELETE RESTRICT,
       note TEXT,
       tags TEXT[],
       is_recurring BOOLEAN DEFAULT FALSE,
       recurring_frequency TEXT,
       receipt_photo_url TEXT,
       is_deleted BOOLEAN DEFAULT FALSE,
       version INT NOT NULL DEFAULT 1,
       created_at TIMESTAMPTZ DEFAULT NOW(),
       updated_at TIMESTAMPTZ DEFAULT NOW()
     );

     CREATE TABLE monthly_budgets (
       id UUID PRIMARY KEY,
       user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
       month_year TEXT NOT NULL,
       total_budget_cap_cents BIGINT NOT NULL,
       daily_burn_cap_cents BIGINT,
       payday_start_day INT DEFAULT 1,
       is_deleted BOOLEAN DEFAULT FALSE,
       version INT NOT NULL DEFAULT 1,
       created_at TIMESTAMPTZ DEFAULT NOW(),
       updated_at TIMESTAMPTZ DEFAULT NOW(),
       UNIQUE(user_id, month_year)
     );
     ```
  2. Enable Row-Level Security (RLS) ensuring users only read and write their own records:
     `CREATE POLICY "Users can manage own data" ON transactions FOR ALL USING (auth.uid() = user_id);`

---

### Story 8.2: Next.js Cloud Sync Route Handler & Idempotent Upserts
*Objective:* Remove static export and implement Next.js API Route Handlers for batch conflict-free synchronization.

#### Ticket 8.2.1: Next.js Configuration Update
* **Target Files:** `next.config.ts`
* **Implementation Steps:**
  1. In `next.config.ts`, remove `output: 'export'` to activate Node.js server runtime features for Route Handlers and Server Actions.

#### Ticket 8.2.2: Batch Sync Route Handler (`/api/sync`)
* **Target Files:** `src/app/api/sync/route.ts`
* **References:** [`NEXTJS_ARCHITECTURE_SPEC.md` §11](file:///c:/Assigment/Calendar-Centric%20Personal%20Expense%20Management%20App/NEXTJS_ARCHITECTURE_SPEC.md#L651-L686)
* **Implementation Steps:**
  1. Implement `POST /api/sync` verifying Supabase auth cookie session.
  2. Process incoming batch mutation payloads using idempotent upserts:
     ```sql
     INSERT INTO transactions (id, user_id, amount_cents, type, date, category_id, is_deleted, version, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (id) DO UPDATE
     SET amount_cents = EXCLUDED.amount_cents,
         is_deleted = EXCLUDED.is_deleted,
         version = EXCLUDED.version,
         updated_at = EXCLUDED.updated_at
     WHERE transactions.version < EXCLUDED.version;
     ```
  3. Return newly updated remote records to the client for local reconciliation.

---

### Story 8.3: Client Outbox Queue & Background Sync Worker
*Objective:* Guarantee 0ms latency on user actions by committing to local IndexedDB first, syncing via background outbox queue when online.

#### Ticket 8.3.1: Sync Worker & Outbox Table
* **Target Files:** `src/services/storage/SyncWorker.ts`, `src/services/storage/DexieDatabase.ts`
* **Implementation Steps:**
  1. Add `outbox: 'id, createdAt'` table to Dexie IndexedDB.
  2. In `DexieRepository`, whenever an entity is added/modified, commit the write immediately with `syncStatus = 'pending_upload'` and enqueue to `outbox`.
  3. `SyncWorker` listens for browser `'online'` events and polls `outbox`:
     - Dispatches pending mutations to `/api/sync`.
     - On 200 OK, marks local records as `syncStatus = 'synced'` and purges outbox entries.

---

### Story 8.4: Supabase SSR Authentication UI
*Objective:* Provide optional cloud account sign-up and multi-device sync management in Settings.

#### Ticket 8.4.1: Cloud Sync Settings Card
* **Target Files:** `src/components/settings/CloudSyncAccountCard.tsx`, `src/app/(auth)/login/page.tsx`
* **Implementation Steps:**
  1. In Settings, add "Cloud Backup & Multi-Device Sync" section with Google/Email OAuth login.
  2. On first cloud login, upload existing local Dexie database snapshot to the cloud seamlessly.

---

## 2. Sprint Acceptance Checklist
- [ ] Writes commit to IndexedDB instantly with 0ms delay even when offline.
- [ ] Bringing network back online triggers automatic background sync of all queued outbox records.
- [ ] Conflicting revisions are resolved deterministically using monotonic entity version numbers.
- [ ] RLS policies strictly block unauthorized cross-user data access.

---

## 3. Ready-to-Use Prompt for Next AI Chat Session

```text
You are an expert Supabase, PostgreSQL, and offline sync architecture engineer executing Sprint 08 for AuraSpend.
Please implement Sprint 08 following the exact specifications in:
- @roadmap/SPRINT_08_SUPABASE_CLOUD_SYNC.md
- @NEXTJS_ARCHITECTURE_SPEC.md (§11)
- @TECH_STACK_SPEC.md

Implement the Supabase PostgreSQL schema with RLS, remove 'output: export' in next.config.ts, build the Next.js /api/sync Route Handler with idempotent upserts, implement the client-side background Outbox Sync Worker, and add the Cloud Sync settings interface.
```
