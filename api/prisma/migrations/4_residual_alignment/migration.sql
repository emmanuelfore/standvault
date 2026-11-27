-- Migration 4_residual_alignment
-- The applied 0_init never created these objects even though
-- prisma/schema.prisma declares them, so every code path touching them
-- fails today (buyer migration fields, period paid_amount/status used by
-- schedule allocation, and the tokens table used by password flows).
-- Safe on existing data: affected tables hold no business rows
-- (verified 2026-09-17).

-- 1. Missing enums (guarded so the migration is re-runnable)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'PeriodStatus') THEN
    CREATE TYPE "PeriodStatus" AS ENUM ('UNPAID', 'PARTIAL', 'PAID');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TokenType') THEN
    CREATE TYPE "TokenType" AS ENUM ('PASSWORD_RESET', 'INVITATION');
  END IF;
END $$;

-- 2. Missing tokens table (matches schema.prisma model tokens)
CREATE TABLE IF NOT EXISTS "tokens" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "type" "TokenType" NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tokens_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tokens_user_id_fkey') THEN
    ALTER TABLE "tokens"
      ADD CONSTRAINT "tokens_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- 3. Missing buyer migration / payment-plan columns
ALTER TABLE "buyers"
  ADD COLUMN IF NOT EXISTS "allocation_date" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "total_contract_price" NUMERIC,
  ADD COLUMN IF NOT EXISTS "payment_plan_months" INTEGER,
  ADD COLUMN IF NOT EXISTS "monthly_instalment" NUMERIC,
  ADD COLUMN IF NOT EXISTS "deposit_amount" NUMERIC,
  ADD COLUMN IF NOT EXISTS "legacy_customer_code" TEXT;

-- 4. Missing instalment period tracking columns
ALTER TABLE "instalment_periods"
  ADD COLUMN IF NOT EXISTS "paid_amount" NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "status" "PeriodStatus" NOT NULL DEFAULT 'UNPAID';
