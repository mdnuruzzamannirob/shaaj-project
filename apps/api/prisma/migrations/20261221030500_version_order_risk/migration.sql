CREATE TABLE "risk_rules" (
  "id" UUID NOT NULL, "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "name" TEXT NOT NULL, "version" INTEGER NOT NULL CHECK ("version" > 0),
  "conditions" JSONB NOT NULL, "active" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "risk_rules_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "risk_rules_name_version_key" ON "risk_rules"("name", "version");
CREATE UNIQUE INDEX "risk_rules_one_active_name" ON "risk_rules"("name") WHERE "active";
CREATE TABLE "risk_reviews" (
  "id" UUID NOT NULL, "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "order_id" UUID NOT NULL, "status" TEXT NOT NULL, "hits" JSONB NOT NULL,
  "reviewer_id" UUID, "reason" TEXT NOT NULL, "reviewed_at" TIMESTAMPTZ,
  CONSTRAINT "risk_reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "risk_reviews_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "risk_reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX "risk_reviews_order_id_idx" ON "risk_reviews"("order_id");
CREATE INDEX "risk_reviews_reviewer_id_idx" ON "risk_reviews"("reviewer_id");
