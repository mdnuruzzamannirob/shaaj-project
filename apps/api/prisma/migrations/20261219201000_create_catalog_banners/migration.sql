-- CreateTable
CREATE TABLE "banners" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "media_id" UUID NOT NULL,
    "target" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "starts_at" TIMESTAMPTZ NOT NULL,
    "ends_at" TIMESTAMPTZ,

    CONSTRAINT "banners_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "banners_media_id_idx" ON "banners"("media_id");

-- AddForeignKey
ALTER TABLE "banners" ADD CONSTRAINT "banners_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "banners" ADD CONSTRAINT "banners_valid_window" CHECK ("ends_at" IS NULL OR "ends_at" > "starts_at");
ALTER TABLE "banners" ADD CONSTRAINT "banners_positive_position" CHECK ("position" > 0);
