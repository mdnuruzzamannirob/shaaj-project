BEGIN;

ALTER TABLE "financial_events" ADD COLUMN "expense_id" UUID;
CREATE INDEX "financial_events_expense_id_idx" ON "financial_events"("expense_id");
ALTER TABLE "financial_events" ADD CONSTRAINT "financial_events_expense_id_fkey"
    FOREIGN KEY ("expense_id") REFERENCES "expenses"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

COMMIT;
