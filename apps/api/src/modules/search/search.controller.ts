import type { RequestHandler } from "express";
import { z } from "zod";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { catalogSlug } from "../categories/schemas/create-category.schema.ts";
import { searchProducts, suggestProducts } from "./search.repository.ts";

const names = z.object({ en: z.string().optional(), bn: z.string().optional() });

const number = z.string().regex(/^\d+$/).transform(Number).pipe(z.int().nonnegative());

const searchQuery = searchablePagination.extend({
  listing: z.enum(["sale", "new-arrivals"]).optional(),
  size: z.string().trim().min(1).max(64).optional(),
  color: z.string().trim().min(1).max(64).optional(),
  category: catalogSlug.optional(),
  minPrice: number.optional(),
  maxPrice: number.optional(),
  available: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  sort: z.enum(["newest", "price-asc", "price-desc"]).default("newest"),
})
  .refine(({ minPrice, maxPrice }) => minPrice === undefined || maxPrice === undefined || minPrice <= maxPrice)
  .refine(({ listing, sort }) => listing !== "new-arrivals" || sort === "newest");

function nameFor(value: unknown, locale: "en" | "bn"): string {
  const row = names.safeParse(value).data;
  return row?.[locale] || row?.en || row?.bn || "";
}

export function createSearchController(prisma: PrismaClient) {
  const invalid = { error: { code: "INVALID_INPUT", message: "Check request fields" } };

  const search: RequestHandler = async (request, response) => {
    const query = searchQuery.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(invalid);
      return;
    }

    const locale = request.acceptsLanguages("en", "bn") === "bn" ? "bn" : "en";
    const results = await searchProducts(prisma, query.data);
    response.vary("Accept-Language");
    response.json({
      ...results,
      items: results.items.map(({ names: localizedNames, ...item }) => ({ ...item, name: nameFor(localizedNames, locale) })),
    });
  };

  const suggest: RequestHandler = async (request, response) => {
    const query = searchablePagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(invalid);
      return;
    }

    const { q, page, limit } = query.data;
    const locale = request.acceptsLanguages("en", "bn") === "bn" ? "bn" : "en";
    const results = await suggestProducts(prisma, q, page, Math.min(limit, 10));
    response.vary("Accept-Language");
    response.json({
      ...results,
      items: results.items.map(({ slug, names: localizedNames }) => ({ slug, name: nameFor(localizedNames, locale) })),
    });
  };

  return { search, suggest };
}
