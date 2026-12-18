import express from "express";
import { z } from "zod";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { attributeInput } from "../attributes/schemas/create-attribute.schema.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { type CatalogInput, CatalogWriteError, writeCatalog } from "../products/products.service.ts";
import { variantInput } from "./schemas/create-variant.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

const variantSelect = { id: true, productId: true, sku: true, options: true, active: true } as const;
const attributeSelect = { id: true, name: true, choices: true } as const;

export function createVariantCatalogRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const json = express.json({ limit: "24kb" });

  for (const collection of ["attributes", "variants"] as const) {
    router.get(`/${collection}`, requireStaffPermission(prisma, config, `${collection}.read`), async (request, response) => {
      const query = searchablePagination.safeParse(request.query);
      if (!query.success) {
        response.status(400).json(errors[400]);
        return;
      }

      const { page, limit, q } = query.data;
      const filter = { contains: q, mode: "insensitive" as const };
      const pagination = { skip: (page - 1) * limit, take: limit };
      const [total, items] = collection === "attributes"
        ? await prisma.$transaction([
          prisma.attribute.count({ where: { name: filter } }),
          prisma.attribute.findMany({
            where: { name: filter }, orderBy: { name: "asc" }, select: attributeSelect, ...pagination,
          }),
        ])
        : await prisma.$transaction([
          prisma.variant.count({ where: { sku: filter } }),
          prisma.variant.findMany({
            where: { sku: filter }, orderBy: { sku: "asc" }, select: variantSelect, ...pagination,
          }),
        ]);
      response.json({ items, total, page, limit });
    });

    router.get(`/${collection}/:id`, requireStaffPermission(prisma, config, `${collection}.read`), async (request, response) => {
      const id = z.uuid().safeParse(request.params.id);
      if (!id.success) {
        response.status(400).json(errors[400]);
        return;
      }

      const where = { id: id.data };
      const result = collection === "attributes"
        ? await prisma.attribute.findUnique({ where, select: attributeSelect })
        : await prisma.variant.findUnique({ where, select: variantSelect });
      if (!result) {
        response.status(404).json(errors[404]);
        return;
      }
      response.json(result);
    });

    function write(update: boolean): express.RequestHandler {
      return async (request, response) => {
        const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
        const id = z.uuid().safeParse(request.params.id);
        let input: CatalogInput | undefined;

        if (collection === "attributes") {
          const parsed = attributeInput.safeParse(request.body);
          if (parsed.success) input = { entity: "attribute", data: parsed.data };
        } else {
          const parsed = variantInput.safeParse(request.body);
          if (parsed.success) input = { entity: "variant", data: parsed.data };
        }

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

    router.post(`/${collection}`, requireStaffPermission(prisma, config, `${collection}.create`, true), json, write(false));
    router.patch(`/${collection}/:id`, requireStaffPermission(prisma, config, `${collection}.update`, true), json, write(true));
  }
  return router;
}
