CREATE FUNCTION catalog_product_name_vector(names jsonb)
RETURNS tsvector
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
RETURN to_tsvector('simple'::regconfig, normalize(coalesce(names->>'en', '') || ' ' || coalesce(names->>'bn', '')));

CREATE INDEX "products_localized_names_fts" ON "products" USING GIN (catalog_product_name_vector("names"));
