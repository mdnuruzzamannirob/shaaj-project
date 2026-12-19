BEGIN;

-- CreateTable
CREATE TABLE "inspections" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lot_id" UUID NOT NULL,
    "inspector_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "accepted" INTEGER NOT NULL DEFAULT 0,
    "rejected" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "inspected_at" TIMESTAMPTZ,

    CONSTRAINT "inspections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "damage_events" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lot_id" UUID NOT NULL,
    "order_line_id" UUID,
    "actor_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "operation_key" TEXT NOT NULL,
    "occurred_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "damage_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "inspections_lot_id_status_idx" ON "inspections"("lot_id", "status");

-- CreateIndex
CREATE INDEX "inspections_inspector_id_idx" ON "inspections"("inspector_id");

-- CreateIndex
CREATE INDEX "inspections_created_at_id_idx" ON "inspections"("created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "damage_events_operation_key_key" ON "damage_events"("operation_key");

-- CreateIndex
CREATE INDEX "damage_events_lot_id_idx" ON "damage_events"("lot_id");

-- CreateIndex
CREATE INDEX "damage_events_order_line_id_idx" ON "damage_events"("order_line_id");

-- CreateIndex
CREATE INDEX "damage_events_actor_id_idx" ON "damage_events"("actor_id");

-- AddForeignKey
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "stock_lots"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "inspections" ADD CONSTRAINT "inspections_inspector_id_fkey" FOREIGN KEY ("inspector_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "damage_events" ADD CONSTRAINT "damage_events_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "stock_lots"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "damage_events" ADD CONSTRAINT "damage_events_order_line_id_fkey" FOREIGN KEY ("order_line_id") REFERENCES "order_lines"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "damage_events" ADD CONSTRAINT "damage_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "inspections" ADD CONSTRAINT "inspections_valid_counts" CHECK (
    "quantity" > 0 AND "accepted" >= 0 AND "rejected" >= 0 AND (
        ("status" IN ('pending', 'cancelled') AND "accepted" = 0 AND "rejected" = 0 AND "inspected_at" IS NULL)
        OR ("status" = 'completed' AND "accepted"::bigint + "rejected" = "quantity" AND "inspected_at" IS NOT NULL)
    )
);

ALTER TABLE "damage_events" ADD CONSTRAINT "damage_events_quantity_positive" CHECK ("quantity" > 0);

COMMIT;
