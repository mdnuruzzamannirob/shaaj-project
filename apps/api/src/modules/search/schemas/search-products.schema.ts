import { z } from "zod";
import { searchablePagination } from "../../../common/schemas/pagination.schema.ts";
import { catalogSlug } from "../../categories/schemas/create-category.schema.ts";

const paisa = z.string().regex(/^\d+$/).transform(Number).pipe(z.int().nonnegative());

export const searchProductsQuery = searchablePagination.extend({
  listing: z.enum(["sale", "new-arrivals", "best-sellers"]).optional(),
  size: z.string().trim().min(1).max(64).optional(),
  color: z.string().trim().min(1).max(64).optional(),
  category: catalogSlug.optional(),
  minPrice: paisa.optional(),
  maxPrice: paisa.optional(),
  available: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  sort: z.enum(["newest", "price-asc", "price-desc", "sales"]).optional(),
})
  .refine(({ minPrice, maxPrice }) => minPrice === undefined || maxPrice === undefined || minPrice <= maxPrice)
  .refine(({ listing, sort }) => {
    if (listing === "new-arrivals") return sort === undefined || sort === "newest";
    if (listing === "best-sellers") return sort === undefined || sort === "sales";
    return true;
  });

export type SearchProductsQuery = z.infer<typeof searchProductsQuery>;
