ALTER TABLE "returns"
  ADD COLUMN "contact_evidence_reference" TEXT,
  ADD COLUMN "review_reason" TEXT,
  ADD COLUMN "reviewed_at" TIMESTAMPTZ;
CREATE INDEX "returns_status_created_at_id_idx" ON "returns"("status", "created_at", "id");
