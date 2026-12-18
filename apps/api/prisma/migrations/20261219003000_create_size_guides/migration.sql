-- AlterTable
ALTER TABLE "products" ADD COLUMN     "size_guide_id" UUID;

-- CreateTable
CREATE TABLE "size_guides" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "rows" JSONB NOT NULL,

    CONSTRAINT "size_guides_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "products_size_guide_id_idx" ON "products"("size_guide_id");

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_size_guide_id_fkey" FOREIGN KEY ("size_guide_id") REFERENCES "size_guides"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "size_guides" ADD CONSTRAINT "size_guides_valid_unit" CHECK ("unit" IN ('cm', 'in'));
