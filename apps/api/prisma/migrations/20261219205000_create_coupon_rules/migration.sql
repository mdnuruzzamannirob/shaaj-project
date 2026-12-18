-- CreateTable
CREATE TABLE "coupons" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "code" TEXT NOT NULL,
    "rules" JSONB NOT NULL,
    "max_uses" INTEGER NOT NULL,
    "starts_at" TIMESTAMPTZ NOT NULL,
    "ends_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "coupons_code_key" ON "coupons"("code");

ALTER TABLE "coupons" ADD CONSTRAINT "coupons_valid_window" CHECK ("starts_at" < "ends_at");
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_positive_cap" CHECK ("max_uses" > 0);
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_normalized_code" CHECK ("code" ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$');
