import express from "express";
import { z } from "zod";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { CatalogWriteError, writeCatalog } from "../products/products.service.ts";
import { collectionSelection, orderedItems } from "./collections.routes.ts";
import { collectionInput } from "./schemas/create-collection.schema.ts";

const selection = { ...collectionSelection, items: orderedItems };
const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

export function createAdminCollectionsRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const requireRead = requireStaffPermission(prisma, config, "collections.read");

  router.get("/", requireRead, async (request, response) => {
    const query = searchablePagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const { q, page, limit } = query.data;
    const where = { slug: { contains: q, mode: "insensitive" as const } };
    const [total, items] = await prisma.$transaction([
      prisma.collection.count({ where }),
      prisma.collection.findMany({
        where, select: selection, orderBy: { slug: "asc" }, skip: (page - 1) * limit, take: limit,
      }),
    ]);
    response.json({ items, total, page, limit });
  });

  router.get("/:id", requireRead, async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const collection = await prisma.collection.findUnique({ where: { id: id.data }, select: selection });
    if (!collection) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(collection);
  });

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

  const json = express.json({ limit: "64kb" });
  router.post("/", requireStaffPermission(prisma, config, "collections.create", true), json, write(false));
  router.patch("/:id", requireStaffPermission(prisma, config, "collections.update", true), json, write(true));
  return router;
}
