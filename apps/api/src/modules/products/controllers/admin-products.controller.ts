import type { RequestHandler } from "express";
import express from "express";
import { z } from "zod";
import { searchablePagination } from "../../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { type CatalogInput, CatalogWriteError, writeCatalog } from "../../catalog/catalog-write.service.ts";
import { searchAdminProducts } from "../repositories/product-name.repository.ts";
import { findAdminProductRecord } from "../repositories/products.repository.ts";
import { bulkProductInput } from "../schemas/bulk-update-products.schema.ts";
import { draftInput } from "../schemas/create-product.schema.ts";
import { productEditInput } from "../schemas/update-product.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

const productQuery = searchablePagination.extend({ status: z.enum(["draft", "published", "archived"]).optional() });

function parseProduct(input: unknown, update: boolean): CatalogInput | null {
  const draft = (update ? productEditInput : draftInput).safeParse(input);
  return draft.success ? { entity: "product", data: draft.data } : null;
}

export function createCatalogController(prisma: PrismaClient) {
  function write(update: boolean): express.RequestHandler {
    return async (request, response) => {
      const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
      const id = z.uuid().safeParse(request.params.id);
      const input = parseProduct(request.body, update);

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

  const listProducts: RequestHandler = async (request, response) => {
    const query = productQuery.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }

    response.json(await searchAdminProducts(prisma, query.data));
  };

  const getProduct: RequestHandler = async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const product = await findAdminProductRecord(prisma, id.data);
    if (!product) {
      response.status(404).json(errors[404]);
      return;
    }

    const { categories, media, ...draft } = product;
    response.json({ ...draft, categoryIds: categories.map(({ categoryId }) => categoryId).sort(), mediaIds: media.map(({ mediaId }) => mediaId) });
  };

  const updateBatch: RequestHandler = async (request, response) => {
    const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
    const input = bulkProductInput.safeParse(request.body);
    if (!key.success || !input.success) {
      response.status(400).json(errors[400]);
      return;
    }

    try {
      response.json(await writeCatalog(prisma, response.locals.staffActor, key.data, { entity: "product-batch", data: input.data }));
    } catch (error) {
      if (!(error instanceof CatalogWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  return { listProducts, getProduct, updateBatch, write };
}
