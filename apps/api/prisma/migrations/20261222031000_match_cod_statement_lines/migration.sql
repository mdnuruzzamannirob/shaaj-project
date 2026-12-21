ALTER TABLE "cod_batch_lines" ADD COLUMN "match_reason" TEXT;
DROP INDEX "cod_batch_lines_payment_id_idx";
CREATE UNIQUE INDEX "cod_batch_lines_payment_id_key" ON "cod_batch_lines"("payment_id");
