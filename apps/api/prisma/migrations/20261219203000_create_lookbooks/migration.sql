-- CreateTable
CREATE TABLE "lookbooks" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "slug" TEXT NOT NULL,
    "titles" JSONB NOT NULL,
    "published_at" TIMESTAMPTZ,

    CONSTRAINT "lookbooks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "looks" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lookbook_id" UUID NOT NULL,
    "media_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "looks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "lookbooks_slug_key" ON "lookbooks"("slug");

-- CreateIndex
CREATE INDEX "looks_media_id_idx" ON "looks"("media_id");

-- CreateIndex
CREATE INDEX "looks_product_id_idx" ON "looks"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "looks_lookbook_id_position_key" ON "looks"("lookbook_id", "position");

-- AddForeignKey
ALTER TABLE "looks" ADD CONSTRAINT "looks_lookbook_id_fkey" FOREIGN KEY ("lookbook_id") REFERENCES "lookbooks"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "looks" ADD CONSTRAINT "looks_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "looks" ADD CONSTRAINT "looks_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "looks" ADD CONSTRAINT "looks_positive_position" CHECK ("position" > 0);
