CREATE TABLE "platform_activity" (
    "id" TEXT PRIMARY KEY,
    "kind" TEXT NOT NULL,
    "email" TEXT,
    "organization" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "platform_activity_kind_created_at_idx" ON "platform_activity" ("kind", "created_at");

CREATE TABLE "workspace_subscriptions" (
    "project_id" TEXT PRIMARY KEY REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "plan" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "amount" DECIMAL(12, 2) NOT NULL CHECK ("amount" >= 0),
    "billing_cycle" TEXT NOT NULL CHECK ("billing_cycle" IN ('MONTHLY', 'ANNUAL')),
    "status" TEXT NOT NULL CHECK ("status" IN ('ACTIVE', 'PAUSED', 'CANCELED')),
    "next_due" DATE NOT NULL,
    "last_paid_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL
);

ALTER TABLE "platform_activity" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "workspace_subscriptions" ENABLE ROW LEVEL SECURITY;
