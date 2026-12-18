import express from "express";
import { z } from "zod";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { CatalogWriteError, writeCatalog } from "../products/products.service.ts";
import { couponInput } from "./schemas/coupon.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};
const selection = { id: true, code: true, rules: true, maxUses: true, startsAt: true, endsAt: true } as const;

export function createCouponsRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "coupons.read");

  router.get("/", read, async (request, response) => {
    const query = searchablePagination.safeParse(request.query);
    if (!query.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { q, page, limit } = query.data;
    const where = { code: { contains: q.toUpperCase() } };
    const [total, items] = await prisma.$transaction([
      prisma.coupon.count({ where }),
      prisma.coupon.findMany({
        where, select: selection, orderBy: { code: "asc" }, skip: (page - 1) * limit, take: limit,
      }),
    ]);
    response.json({ items, total, page, limit });
  });

  router.get("/:id", read, async (request, response) => {
    const id = z.uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const coupon = await prisma.coupon.findUnique({ where: { id: id.data }, select: selection });
    if (!coupon) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(coupon);
  });

  function write(update: boolean): express.RequestHandler {
    return async (request, response) => {
      const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
      const id = z.uuid().safeParse(request.params.id);
      const parsed = couponInput.safeParse(request.body);
      if (!key.success || !parsed.success || (update && !id.success)) {
        response.status(400).json(errors[400]);
        return;
      }
      try {
        response.json(await writeCatalog(
          prisma, response.locals.staffActor, key.data, { entity: "coupon", data: parsed.data }, id.data,
        ));
      } catch (error) {
        if (!(error instanceof CatalogWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }

  const json = express.json({ limit: "8kb" });
  router.post("/", requireStaffPermission(prisma, config, "coupons.create", true), json, write(false));
  router.patch("/:id", requireStaffPermission(prisma, config, "coupons.update", true), json, write(true));
  return router;
}
