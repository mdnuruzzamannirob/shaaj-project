CREATE TABLE "notifications" (
  "id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "user_id" UUID REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "channel" TEXT NOT NULL,
  "event_key" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "provider_reference" TEXT,
  "provider_status" TEXT,
  "read_at" TIMESTAMPTZ,
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "notifications_event_key_key" ON "notifications" ("event_key");
CREATE INDEX "notifications_channel_status_created_at_id_idx" ON "notifications" ("channel", "status", "created_at", "id");
CREATE INDEX "notifications_user_id_channel_created_at_id_idx" ON "notifications" ("user_id", "channel", "created_at", "id");
