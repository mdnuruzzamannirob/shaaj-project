import type { RequestHandler } from "express";
import express from "express";
import { z } from "zod";
import { accessDenied } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import { ProcurementWriteError } from "../procurement/procurement-write.ts";
import { receivePurchase } from "./purchase-receiving.service.ts";
import { findPurchaseWithLines, listPurchaseRecords, selection } from "./purchases.repository.ts";
import { confirmPurchase, saveDraftPurchase } from "./purchases.service.ts";
import { draftPurchaseInput } from "./schemas/create-purchase.schema.ts";
import { receivePurchaseInput } from "./schemas/receive-purchase.schema.ts";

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

function toResponse(purchase: Prisma.PurchaseGetPayload<{ select: typeof selection }>) {
  return {
    ...purchase,
    lineItems: purchase.lineItems.map((line) => ({ ...line, cost: Number(line.cost) })),
  };
}

export function createPurchasesController(prisma: PrismaClient) {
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

  const listPurchases: RequestHandler = async (request, response) => {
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
    const [total, items] = await listPurchaseRecords(prisma, where, page, limit);
    response.json({ items: items.map(toResponse), page, limit, total });
  };

  const getPurchase: RequestHandler = async (request, response) => {
    const id = purchaseId.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const [purchase] = await findPurchaseWithLines(prisma, id.data);
    if (!purchase) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(toResponse(purchase));
  };

  const handleConfirmPurchase: RequestHandler = async (request, response) => {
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
  };

  const handleReceivePurchase: RequestHandler = async (request, response) => {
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
  };

  return { listPurchases, getPurchase, confirmPurchase: handleConfirmPurchase, receivePurchase: handleReceivePurchase, write };
}
