CREATE TABLE "visits" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "visit_key" TEXT NOT NULL,
    "order_id" UUID,

    CONSTRAINT "visits_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "visits_visit_key_key" ON "visits"("visit_key");
CREATE UNIQUE INDEX "visits_order_id_key" ON "visits"("order_id");
CREATE INDEX "visits_created_at_idx" ON "visits"("created_at");

ALTER TABLE "visits" ADD CONSTRAINT "visits_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
