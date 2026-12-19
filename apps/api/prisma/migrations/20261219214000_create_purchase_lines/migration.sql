CREATE TABLE "purchase_lines" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "purchase_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "cost" BIGINT NOT NULL,

    CONSTRAINT "purchase_lines_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "purchase_lines_quantity_positive" CHECK ("quantity" > 0),
    CONSTRAINT "purchase_lines_cost_valid" CHECK ("cost" BETWEEN 0 AND 9007199254740991)
);

CREATE UNIQUE INDEX "purchase_lines_purchase_id_variant_id_key" ON "purchase_lines"("purchase_id", "variant_id");
CREATE INDEX "purchase_lines_variant_id_idx" ON "purchase_lines"("variant_id");

ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "variants"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
