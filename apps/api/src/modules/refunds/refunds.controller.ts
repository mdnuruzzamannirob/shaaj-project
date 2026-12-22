import type { RequestHandler } from "express";
import { z } from "zod";
import { accessDenied } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { orderIdempotencyKey } from "../orders/schemas/cancel-order.schema.ts";
import { ProcurementWriteError } from "../procurement/procurement-write.ts";
import { returnLineId } from "../returns/schemas/create-return.schema.ts";
import { refundResponse } from "./dto/refund-response.dto.ts";
import { listRefunds, readStaffRefund } from "./refunds.repository.ts";
import { requestPaidCancellationRefund, requestRefund, transitionRefund } from "./refunds.service.ts";
import { refundActionInput } from "./schemas/approve-refund.schema.ts";
import { createRefundInput } from "./schemas/create-refund.schema.ts";
import { startPaidCancellationRefundInput } from "./schemas/start-paid-cancellation-refund.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: accessDenied,
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};
const listInput = searchablePagination.extend({
  status: z.enum(["requested", "approved", "processing", "refunded", "rejected"]).optional(),
});
const customerPagination = searchablePagination.omit({ q: true });

export function createRefundsController(prisma: PrismaClient) {
  const startPaidCancellation: RequestHandler = async (request, response) => {
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    const input = startPaidCancellationRefundInput.safeParse(request.body);
    if (!key.success || !input.success) { response.status(400).json(errors[400]); return; }
    try {
      response.json(await requestPaidCancellationRefund(prisma, response.locals.staffActor, key.data, input.data));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };
  const create: RequestHandler = async (request, response) => {
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    const input = createRefundInput.safeParse(request.body);
    if (!key.success || !input.success) { response.status(400).json(errors[400]); return; }
    try {
      response.json(await requestRefund(prisma, response.locals.customerId, key.data, input.data));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };
  const own: RequestHandler = async (request, response) => {
    const input = customerPagination.safeParse(request.query);
    if (!input.success) { response.status(400).json(errors[400]); return; }
    const result = await listRefunds(prisma, { ...input.data, customerId: response.locals.customerId });
    response.json({ ...result, items: result.items.map((row) => {
      const { id, amount, status } = refundResponse(row);
      return { id, amount, status };
    }) });
  };
  const list: RequestHandler = async (request, response) => {
    const input = listInput.safeParse(request.query);
    if (!input.success) { response.status(400).json(errors[400]); return; }
    const result = await listRefunds(prisma, input.data);
    response.json({ ...result, items: result.items.map(refundResponse) });
  };
  const detail: RequestHandler = async (request, response) => {
    const id = returnLineId.safeParse(request.params.id);
    if (!id.success) { response.status(400).json(errors[400]); return; }
    const row = await readStaffRefund(prisma, id.data);
    if (!row) { response.status(404).json(errors[404]); return; }
    response.json(refundResponse(row));
  };
  const transition: RequestHandler = async (request, response) => {
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    const id = returnLineId.safeParse(request.params.id);
    const input = refundActionInput.safeParse(request.body);
    if (!key.success || !id.success || !input.success) { response.status(400).json(errors[400]); return; }
    try {
      response.json(await transitionRefund(prisma, response.locals.staffActor, key.data, id.data, input.data));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };
  return { startPaidCancellation, create, own, list, detail, transition };
}
