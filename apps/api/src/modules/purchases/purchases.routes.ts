import express from "express";
import { z } from "zod";
import { accessDenied, requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { ProcurementWriteError } from "../procurement/procurement-write.ts";
import { receivePurchase } from "./purchase-receiving.service.ts";
import { receivePurchaseInput } from "./schemas/receive-purchase.schema.ts";
import { confirmPurchase, saveDraftPurchase } from "./purchases.service.ts";
import { draftPurchaseInput } from "./schemas/create-purchase.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: accessDenied,
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};
const purchaseId = z.uuid().transform((value) => value.toLowerCase());
const idempotencyKey = z.string().trim().min(1).max(100);
const confirmationInput = z.strictObject({}).default({});
const purchaseQuery = searchablePagination.extend({ status: z.string().trim().min(1).max(40).optional() });
const selection = {
  id: true, supplierId: true, reference: true, status: true,
  lineItems: { select: { id: true, variantId: true, quantity: true, cost: true }, orderBy: { variantId: "asc" } },
} satisfies Prisma.PurchaseSelect;

function toResponse(purchase: Prisma.PurchaseGetPayload<{ select: typeof selection }>) {
  return {
    ...purchase,
    lineItems: purchase.lineItems.map((line) => ({ ...line, cost: Number(line.cost) })),
  };
}

export function createPurchasesRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "purchases.read");

  router.get("/", read, async (request, response) => {
    const parsed = purchaseQuery.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { q, status, page, limit } = parsed.data;
    const where: Prisma.PurchaseWhereInput = {
      ...(status ? { status } : {}),
      ...(q ? { reference: { contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } } : {}),
    };
    const [total, items] = await prisma.$transaction([
      prisma.purchase.count({ where }),
      prisma.purchase.findMany({
        where, select: selection, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit, take: limit,
      }),
    ], { isolationLevel: "RepeatableRead" });
    response.json({ items: items.map(toResponse), page, limit, total });
  });

  router.get("/:id", read, async (request, response) => {
    const id = purchaseId.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const [purchase] = await prisma.$transaction([
      prisma.purchase.findUnique({ where: { id: id.data }, select: selection }),
    ], { isolationLevel: "RepeatableRead" });
    if (!purchase) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(toResponse(purchase));
  });

  function write(update: boolean): express.RequestHandler {
    return async (request, response) => {
      const key = idempotencyKey.safeParse(request.get("Idempotency-Key"));
      const id = purchaseId.safeParse(request.params.id);
      const parsed = draftPurchaseInput.safeParse(request.body);
      if (!key.success || !parsed.success || (update && !id.success)) {
        response.status(400).json(errors[400]);
        return;
      }
      try {
        response.json(await saveDraftPurchase(prisma, response.locals.staffActor, key.data, parsed.data, id.data));
      } catch (error) {
        if (!(error instanceof ProcurementWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    };
  }

  const json = express.json({ limit: "32kb" });
  router.post("/", requireStaffPermission(prisma, config, "purchases.create", true), json, write(false));
  router.patch("/:id", requireStaffPermission(prisma, config, "purchases.update", true), json, write(true));
  router.post("/:id/confirm", requireStaffPermission(prisma, config, "purchases.confirm", true), json, async (request, response) => {
    const key = idempotencyKey.safeParse(request.get("Idempotency-Key"));
    const id = purchaseId.safeParse(request.params.id);
    if (!key.success || !id.success || !confirmationInput.safeParse(request.body).success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      response.json(await confirmPurchase(prisma, response.locals.staffActor, key.data, id.data));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  });
  router.post("/:id/receipts", requireStaffPermission(prisma, config, "purchases.receive", true), json, async (request, response) => {
    const key = idempotencyKey.safeParse(request.get("Idempotency-Key"));
    const id = purchaseId.safeParse(request.params.id);
    const input = receivePurchaseInput.safeParse(request.body);
    if (!key.success || !id.success || !input.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      response.json(await receivePurchase(prisma, response.locals.staffActor, key.data, id.data, input.data));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  });
  return router;
}
