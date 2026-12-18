-- CreateTable
CREATE TABLE "privacy_policy_versions" (
    "version" TEXT NOT NULL,
    "published_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "content_hash" TEXT NOT NULL,

    CONSTRAINT "privacy_policy_versions_pkey" PRIMARY KEY ("version")
);

-- CreateTable
CREATE TABLE "consent_events" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sequence" BIGSERIAL NOT NULL,
    "customer_id" UUID NOT NULL,
    "purpose" TEXT NOT NULL,
    "policy_version" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "source" TEXT NOT NULL,
    "recorded_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consent_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "consent_events_sequence_key" ON "consent_events"("sequence");

-- CreateIndex
CREATE INDEX "consent_events_customer_id_purpose_policy_version_sequence_idx" ON "consent_events"("customer_id", "purpose", "policy_version", "sequence");

-- AddForeignKey
ALTER TABLE "consent_events" ADD CONSTRAINT "consent_events_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "consent_events" ADD CONSTRAINT "consent_events_policy_version_fkey" FOREIGN KEY ("policy_version") REFERENCES "privacy_policy_versions"("version") ON DELETE RESTRICT ON UPDATE RESTRICT;
