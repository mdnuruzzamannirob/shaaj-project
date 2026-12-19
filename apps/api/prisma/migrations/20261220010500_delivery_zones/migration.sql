BEGIN;
CREATE TABLE "zones" (
  "id" UUID PRIMARY KEY, "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "name" TEXT NOT NULL, "active" BOOLEAN NOT NULL
);
CREATE TABLE "zone_locations" (
  "id" UUID PRIMARY KEY, "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "zone_id" UUID NOT NULL REFERENCES "zones"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "location_id" UUID NOT NULL UNIQUE REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX "zone_locations_zone_id_idx" ON "zone_locations"("zone_id");
CREATE TABLE "shipping_methods" (
  "id" UUID PRIMARY KEY, "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "zone_id" UUID NOT NULL REFERENCES "zones"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  "carrier" TEXT NOT NULL, "name" TEXT NOT NULL, "fee" BIGINT NOT NULL CHECK ("fee" >= 0),
  "active" BOOLEAN NOT NULL
);
CREATE INDEX "shipping_methods_zone_id_idx" ON "shipping_methods"("zone_id");
COMMIT;
