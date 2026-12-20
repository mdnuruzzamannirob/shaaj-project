import type { RequestHandler } from "express";
import express from "express";
import { z } from "zod";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { CatalogWriteError, writeCatalog } from "../catalog/catalog-write.service.ts";
import { findAttribute, listAttributes } from "./attributes.repository.ts";
import { attributeInput } from "./schemas/create-attribute.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

export function createAttributesController(prisma: PrismaClient) {
  function write(update: boolean): express.RequestHandler {
    return async (request, response) => {
      const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
      const id = z.uuid().safeParse(request.params.id);
      const parsed = attributeInput.safeParse(request.body);
      if (!key.success || !parsed.success || (update && !id.success)) {
        response.status(400).json(errors[400]);
        return;
      }

      try {
        response.json(await writeCatalog(prisma, response.locals.staffActor, key.data, { entity: "attribute", data: parsed.data }, id.data));
      } catch (error) {
        if (!(error instanceof CatalogWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }

  const listCatalog: RequestHandler = async (request, response) => {
    const query = searchablePagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const { page, limit, q } = query.data;
    const filter = { contains: q, mode: "insensitive" as const };
    const pagination = { skip: (page - 1) * limit, take: limit };
    const [total, items] = await listAttributes(prisma, filter, pagination);
    response.json({ items, total, page, limit });
  };

  const getCatalogItem: RequestHandler = async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const where = { id: id.data };
    const result = await findAttribute(prisma, where);
    if (!result) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(result);
  };

  return { listCatalog, getCatalogItem, write };
}
