BEGIN;

CREATE TABLE "financial_events" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "damage_id" UUID,
    "kind" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "direction" TEXT NOT NULL,
    "event_key" TEXT NOT NULL,
    "recognized_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "financial_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "financial_events_unsigned_amount" CHECK ("amount" >= 0)
);

CREATE UNIQUE INDEX "financial_events_damage_id_key" ON "financial_events"("damage_id");
CREATE UNIQUE INDEX "financial_events_event_key_key" ON "financial_events"("event_key");
CREATE INDEX "financial_events_kind_recognized_at_idx" ON "financial_events"("kind", "recognized_at");

ALTER TABLE "financial_events" ADD CONSTRAINT "financial_events_damage_id_fkey"
    FOREIGN KEY ("damage_id") REFERENCES "damage_events"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

COMMIT;
