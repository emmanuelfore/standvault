-- Migration 3_schema_alignment
-- Aligns the live database with prisma/schema.prisma and the application's
-- actual read/write patterns:
--   * EntryType 'FEE' (services write FEE; DB enum only had CHARGE)
--   * StandStatus 'HELD' (admin UI writes HELD; rejected by client + DB)
--   * Missing columns the code reads/writes (project config FIXED deposits,
--     ledger allocation/payment metadata, POP mobile fields + id default)
--   * Missing FKs (penalties, period closed_by, notification author, importer)
--   * Missing unique constraints + performance indexes
-- Safe on existing data: DB holds no business rows (verified 2026-09-17).

-- 1. Enum values (guarded so the migration is re-runnable)
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'EntryType' AND e.enumlabel = 'FEE'
  ) THEN
    ALTER TYPE "EntryType" ADD VALUE 'FEE';
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'StandStatus' AND e.enumlabel = 'HELD'
  ) THEN
    ALTER TYPE "StandStatus" ADD VALUE 'HELD';
  END IF;
END $$;

-- 2. Columns the application reads/writes but which do not exist yet
ALTER TABLE "project_configs"
  ADD COLUMN IF NOT EXISTS "deposit_amount" NUMERIC,
  ADD COLUMN IF NOT EXISTS "deposit_type" TEXT NOT NULL DEFAULT 'PERCENTAGE';

ALTER TABLE "ledger_entries"
  ADD COLUMN IF NOT EXISTS "allocation_type" TEXT NOT NULL DEFAULT 'STAND',
  ADD COLUMN IF NOT EXISTS "allocation_target_id" TEXT,
  ADD COLUMN IF NOT EXISTS "payment_method" TEXT,
  ADD COLUMN IF NOT EXISTS "reference" TEXT;

ALTER TABLE "pop_submissions"
  ADD COLUMN IF NOT EXISTS "reference_number" TEXT,
  ADD COLUMN IF NOT EXISTS "notes" TEXT,
  ADD COLUMN IF NOT EXISTS "allocation_type" TEXT NOT NULL DEFAULT 'STAND',
  ADD COLUMN IF NOT EXISTS "allocation_target_id" TEXT,
  ADD COLUMN IF NOT EXISTS "payment_method" TEXT;

-- pop_submissions.id has no default but the service creates rows without one
ALTER TABLE "pop_submissions"
  ALTER COLUMN "id" SET DEFAULT gen_random_uuid()::text;

-- 3. Unique constraints (Prisma-convention names so future diffs stay clean)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stands_project_id_stand_number_key') THEN
    ALTER TABLE "stands" ADD CONSTRAINT "stands_project_id_stand_number_key" UNIQUE ("project_id", "stand_number");
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'instalment_schedules_buyer_id_version_key') THEN
    ALTER TABLE "instalment_schedules" ADD CONSTRAINT "instalment_schedules_buyer_id_version_key" UNIQUE ("buyer_id", "version");
  END IF;
END $$;

-- 4. Missing foreign keys (all verified orphan-free on 2026-09-17)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'penalty_calculations_buyer_id_fkey') THEN
    ALTER TABLE "penalty_calculations"
      ADD CONSTRAINT "penalty_calculations_buyer_id_fkey"
      FOREIGN KEY ("buyer_id") REFERENCES "buyers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reconciliation_periods_closed_by_fkey') THEN
    ALTER TABLE "reconciliation_periods"
      ADD CONSTRAINT "reconciliation_periods_closed_by_fkey"
      FOREIGN KEY ("closed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notifications_user_id_fkey') THEN
    ALTER TABLE "notifications"
      ADD CONSTRAINT "notifications_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'migration_imports_committed_by_fkey') THEN
    ALTER TABLE "migration_imports"
      ADD CONSTRAINT "migration_imports_committed_by_fkey"
      FOREIGN KEY ("committed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- 5. Performance indexes for the hottest query paths
CREATE INDEX IF NOT EXISTS "ledger_entries_buyer_id_effective_date_entry_type_idx"
  ON "ledger_entries" ("buyer_id", "effective_date", "entry_type");

CREATE INDEX IF NOT EXISTS "pop_submissions_status_buyer_id_idx"
  ON "pop_submissions" ("status", "buyer_id");

CREATE INDEX IF NOT EXISTS "notifications_buyer_id_created_at_idx"
  ON "notifications" ("buyer_id", "created_at");

CREATE INDEX IF NOT EXISTS "instalment_periods_schedule_id_due_date_idx"
  ON "instalment_periods" ("schedule_id", "due_date");
