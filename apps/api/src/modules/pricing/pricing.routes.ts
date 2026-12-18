import express from "express";
import { z } from "zod";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { type CatalogInput, CatalogWriteError, writeCatalog } from "../products/products.service.ts";
import { effectivePrice } from "./price-calculator.service.ts";
import { priceBatchInput } from "./schemas/bulk-update-prices.schema.ts";
import { priceInput } from "./schemas/update-price.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};
const selection = { id: true, variantId: true, regular: true, sale: true, startsAt: true, endsAt: true } as const;

function serialize(price: { regular: bigint; sale: bigint | null; startsAt: Date | null; endsAt: Date | null }, at: Date) {
  return { ...price, regular: Number(price.regular), sale: price.sale === null ? null : Number(price.sale), effective: Number(effectivePrice(price, at)) };
}

export function createPricingRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "pricing.read");

  router.get("/", read, async (request, response) => {
    const query = searchablePagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }

    const { q, page, limit } = query.data;
    const where = { variant: { sku: { contains: q, mode: "insensitive" as const } } };
    const [total, items] = await prisma.$transaction([
      prisma.price.count({ where }),
      prisma.price.findMany({
        where, select: selection, orderBy: { id: "asc" }, skip: (page - 1) * limit, take: limit,
      }),
    ]);
    const now = new Date();
    response.json({ items: items.map((price) => serialize(price, now)), total, page, limit });
  });

  router.get("/:id", read, async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const price = await prisma.price.findUnique({ where: { id: id.data }, select: selection });
    if (!price) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(serialize(price, new Date()));
  });

  function write(mode: "create" | "update" | "batch"): express.RequestHandler {
    return async (request, response) => {
      const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
      const id = z.uuid().safeParse(request.params.id);
      let input: CatalogInput | undefined;
      if (mode === "batch") {
        const parsed = priceBatchInput.safeParse(request.body);
        if (parsed.success) input = { entity: "price-batch", data: parsed.data };
      } else {
        const parsed = priceInput.safeParse(request.body);
        if (parsed.success) input = { entity: "price", data: parsed.data };
      }
      if (!input || !key.success || (mode === "update" && !id.success)) {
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

  const json = express.json({ limit: "16kb" });
  router.post("/", requireStaffPermission(prisma, config, "pricing.create", true), json, write("create"));
  const update = requireStaffPermission(prisma, config, "pricing.update", true);
  router.patch("/batch", update, json, write("batch"));
  router.patch("/:id", update, json, write("update"));
  return router;
}
