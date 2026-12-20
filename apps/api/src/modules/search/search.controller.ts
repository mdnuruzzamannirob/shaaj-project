import type { RequestHandler } from "express";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { localizedProductText } from "../products/localized-product-text.ts";
import { searchProductsQuery } from "./schemas/search-products.schema.ts";
import { searchProducts, suggestProducts } from "./search.repository.ts";

export function createSearchController(prisma: PrismaClient) {
  const invalid = { error: { code: "INVALID_INPUT", message: "Check request fields" } };

  const search: RequestHandler = async (request, response) => {
    const query = searchProductsQuery.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(invalid);
      return;
    }

    const locale = request.acceptsLanguages("en", "bn") === "bn" ? "bn" : "en";
    const results = await searchProducts(prisma, query.data);
    response.vary("Accept-Language");
    response.json({
      ...results,
      items: results.items.map(({ names: localizedNames, ...item }) => ({ ...item, name: localizedProductText(localizedNames, locale) })),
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
      items: results.items.map(({ slug, names: localizedNames }) => ({ slug, name: localizedProductText(localizedNames, locale) })),
    });
  };

  return { search, suggest };
}
