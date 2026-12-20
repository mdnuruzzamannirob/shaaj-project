import type { RequestHandler } from "express";
import { z } from "zod";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { type CatalogInput, CatalogWriteError, writeCatalog } from "../catalog/catalog-write.service.ts";
import { findCategoryRecord, listCategoryRecords } from "./categories.repository.ts";
import { categoryInput } from "./schemas/create-category.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

function parseCategory(input: unknown): CatalogInput | null {
  const category = categoryInput.safeParse(input);
  return category.success ? { entity: "category", data: category.data } : null;
}

export function createAdminCategoriesController(prisma: PrismaClient) {
  function write(update: boolean): RequestHandler {
    return async (request, response) => {
      const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
      const id = z.uuid().safeParse(request.params.id);
      const input = parseCategory(request.body);

      if (!key.success || !input || (update && !id.success)) {
        response.status(400).json(errors[400]);
        return;
      }

      try {
        response.json(await writeCatalog(prisma, response.locals.staffActor, key.data, input, id.data));
      } catch (error) {
        if (!(error instanceof CatalogWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }

  const listCategories: RequestHandler = async (request, response) => {
    const query = searchablePagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const { q, page, limit } = query.data;
    const where = { slug: { contains: q, mode: "insensitive" as const } };
    const [total, items] = await listCategoryRecords(prisma, where, page, limit);
    response.json({ items, total, page, limit });
  };

  const getCategory: RequestHandler = async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const category = await findCategoryRecord(prisma, id.data);
    if (!category) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(category);
  };

  return { listCategories, getCategory, write };
}
