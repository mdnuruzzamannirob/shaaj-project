ALTER TABLE "shipments" ADD COLUMN "delivered_at" TIMESTAMPTZ;

CREATE TABLE "returns" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "line_id" UUID NOT NULL REFERENCES "order_lines"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "sellable" INTEGER CHECK ("sellable" BETWEEN 0 AND "quantity"),
  "received_at" TIMESTAMPTZ,
  CONSTRAINT "returns_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "returns_line_id_idx" ON "returns"("line_id");

CREATE TABLE "return_claim_allocations" (
  "return_id" UUID NOT NULL REFERENCES "returns"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "shipment_id" UUID NOT NULL REFERENCES "shipments"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  CONSTRAINT "return_claim_allocations_pkey" PRIMARY KEY ("return_id", "shipment_id")
);
CREATE INDEX "return_claim_allocations_shipment_id_idx" ON "return_claim_allocations"("shipment_id");
