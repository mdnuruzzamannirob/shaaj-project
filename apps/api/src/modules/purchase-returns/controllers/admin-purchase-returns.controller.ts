import type { RequestHandler } from "express";
import { z } from "zod";
import { accessDenied } from "../../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../../common/schemas/pagination.schema.ts";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { ProcurementWriteError } from "../../procurement/procurement-write.ts";
import { jsonPaisa } from "../../supplier-payables/services/supplier-payables.service.ts";
import { findPurchaseReturnRecord, listPurchaseReturnRecords, selection } from "../repositories/purchase-returns.repository.ts";
import { transitionPurchaseReturnInput } from "../schemas/approve-purchase-return.schema.ts";
import { createPurchaseReturnInput, returnId } from "../schemas/create-purchase-return.schema.ts";
import { requestPurchaseReturn, transitionPurchaseReturn } from "../services/purchase-returns.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: accessDenied,
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};

const query = searchablePagination.omit({ q: true }).extend({
  supplierId: returnId.optional(),
  status: z.enum(["requested", "approved", "rejected", "cancelled", "completed"]).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
}).refine(({ from, to }) => !from || !to || from <= to);

const idempotencyKey = z.string().trim().min(1).max(100);

const nextDay = (day: string) => new Date(new Date(day).getTime() + 86_400_000);

function toResponse(row: Prisma.PurchaseReturnGetPayload<{
  select: typeof selection & { completedAt: true; handoverReference: true; completionReason: true };
}>) {
  return {
    ...row, credit: jsonPaisa(row.lines.reduce((sum, line) => sum + line.credit, 0n)),
    lines: row.lines.map((line) => ({ ...line, credit: jsonPaisa(line.credit) })),
  };
}

export function createPurchaseReturnsController(prisma: PrismaClient) {
  const listReturns: RequestHandler = async (request, response) => {
    const parsed = query.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { supplierId, status, from, to, page, limit } = parsed.data;
    const where = { supplierId, status, createdAt: { gte: from ? new Date(from) : undefined, lt: to ? nextDay(to) : undefined } };
    const [total, rows] = await listPurchaseReturnRecords(prisma, where, page, limit);
    response.json({
      total, page, limit, items: rows.map(({ lines, ...row }) => ({
        ...row, credit: jsonPaisa(lines.reduce((sum, line) => sum + line.credit, 0n)),
      })),
    });
  };

  const getReturn: RequestHandler = async (request, response) => {
    const id = returnId.safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const row = await findPurchaseReturnRecord(prisma, id.data);
    if (!row) {
      response.status(404).json(errors[404]);
      return;
    }
    response.json(toResponse(row));
  };

  const createReturn: RequestHandler = async (request, response) => {
    const key = idempotencyKey.safeParse(request.get("Idempotency-Key"));
    const input = createPurchaseReturnInput.safeParse(request.body);
    if (!key.success || !input.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      response.json(await requestPurchaseReturn(prisma, response.locals.staffActor, key.data, input.data));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  const transitionReturn: RequestHandler = async (request, response) => {
    const key = idempotencyKey.safeParse(request.get("Idempotency-Key"));
    const id = returnId.safeParse(request.params.id);
    const input = transitionPurchaseReturnInput.safeParse(request.body);
    if (!key.success || !id.success || !input.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      response.json(await transitionPurchaseReturn(prisma, response.locals.staffActor, key.data, id.data, input.data));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  return { listReturns, getReturn, createReturn, transitionReturn };
}
