ALTER TABLE "cod_batches"
  ADD COLUMN "last_reconciled_at" TIMESTAMPTZ,
  ADD COLUMN "next_reconcile_at" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "scheduled_attempts" INTEGER NOT NULL DEFAULT 0;

UPDATE "cod_batches" SET "next_reconcile_at" = NULL WHERE "status" = 'reconciled';

CREATE INDEX "cod_batches_next_reconcile_at_id_idx" ON "cod_batches"("next_reconcile_at", "id");
