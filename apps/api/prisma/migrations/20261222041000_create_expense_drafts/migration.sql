-- CreateTable
CREATE TABLE "expense_categories" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "name" TEXT NOT NULL,
    "normalized_name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "expense_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expenses" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "category_id" UUID NOT NULL,
    "amount" BIGINT NOT NULL,
    "description" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "incurred_at" TIMESTAMPTZ NOT NULL,
    "posted_at" TIMESTAMPTZ,
    "actor_id" UUID NOT NULL,
    "corrected_from_id" UUID,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "expense_categories_normalized_name_key" ON "expense_categories"("normalized_name");

-- CreateIndex
CREATE UNIQUE INDEX "expenses_corrected_from_id_key" ON "expenses"("corrected_from_id");

-- CreateIndex
CREATE INDEX "expenses_category_id_idx" ON "expenses"("category_id");

-- CreateIndex
CREATE INDEX "expenses_actor_id_idx" ON "expenses"("actor_id");

-- CreateIndex
CREATE INDEX "expenses_incurred_at_id_idx" ON "expenses"("incurred_at", "id");

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "expense_categories"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_corrected_from_id_fkey" FOREIGN KEY ("corrected_from_id") REFERENCES "expenses"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "expenses" ADD CONSTRAINT "expenses_amount_positive" CHECK (amount > 0);
