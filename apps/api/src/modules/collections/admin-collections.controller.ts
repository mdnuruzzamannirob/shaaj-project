import type { RequestHandler } from "express";
import express from "express";
import { z } from "zod";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { CatalogWriteError, writeCatalog } from "../catalog/catalog-write.service.ts";
import { findAdminCollectionRecord, listAdminCollectionRecords } from "./collections.repository.ts";
import { collectionInput } from "./schemas/create-collection.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

export function createAdminCollectionsController(prisma: PrismaClient) {
  function write(update: boolean): express.RequestHandler {
    return async (request, response) => {
      const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
      const id = z.uuid().safeParse(request.params.id);
      const input = collectionInput.safeParse(request.body);
      if (!key.success || !input.success || (update && !id.success)) {
        response.status(400).json(errors[400]);
        return;
      }

      try {
        response.json(await writeCatalog(
          prisma, response.locals.staffActor, key.data, { entity: "collection", data: input.data }, id.data,
        ));
      } catch (error) {
        if (!(error instanceof CatalogWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }

  const listCollections: RequestHandler = async (request, response) => {
    const query = searchablePagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const { q, page, limit } = query.data;
    const where = { slug: { contains: q, mode: "insensitive" as const } };
    const [total, items] = await listAdminCollectionRecords(prisma, where, page, limit);
    response.json({ items, total, page, limit });
  };

  const getCollection: RequestHandler = async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const collection = await findAdminCollectionRecord(prisma, id.data);
    if (!collection) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(collection);
  };

  return { listCollections, getCollection, write };
}
