CREATE TABLE "reviews" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "line_id" UUID NOT NULL REFERENCES "order_lines"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "customer_id" UUID NOT NULL REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "stars" INTEGER NOT NULL CHECK ("stars" BETWEEN 1 AND 5),
  "body" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1 CHECK ("revision" > 0),
  CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "reviews_line_id_key" ON "reviews" ("line_id");
CREATE INDEX "reviews_customer_id_idx" ON "reviews" ("customer_id");
CREATE INDEX "reviews_status_created_at_id_idx" ON "reviews" ("status", "created_at", "id");
