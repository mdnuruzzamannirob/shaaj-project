CREATE TABLE "data_requests" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "customer_id" UUID NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('access', 'deletion')),
  "status" TEXT NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'processing', 'completed', 'rejected')),
  "request_key" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "reviewer_id" UUID,
  "resolved_at" TIMESTAMPTZ,
  "resolve_key" TEXT,
  CONSTRAINT "data_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "data_requests_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "data_requests_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE UNIQUE INDEX "data_requests_customer_id_request_key_key" ON "data_requests"("customer_id", "request_key");
CREATE UNIQUE INDEX "data_requests_one_active_kind" ON "data_requests"("customer_id", "kind") WHERE "status" IN ('pending', 'processing');
CREATE INDEX "data_requests_reviewer_id_idx" ON "data_requests"("reviewer_id");
