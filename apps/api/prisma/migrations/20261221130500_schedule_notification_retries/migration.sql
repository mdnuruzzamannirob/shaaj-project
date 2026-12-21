ALTER TABLE "notifications"
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0 CHECK ("attempts" >= 0),
  ADD COLUMN "next_attempt_at" TIMESTAMPTZ;
