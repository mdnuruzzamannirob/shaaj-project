BEGIN;

ALTER TABLE "abandoned_carts" ADD COLUMN "reminder_queued_at" TIMESTAMPTZ;
CREATE INDEX "abandoned_carts_reminder_state_reminder_queued_at_id_idx"
    ON "abandoned_carts" ("reminder_state", "reminder_queued_at", "id");

COMMIT;
