import type { RequestHandler } from "express";
import { z } from "zod";
import { accessDenied } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { orderIdempotencyKey } from "../orders/schemas/cancel-order.schema.ts";
import { ProcurementWriteError } from "../procurement/procurement-write.ts";
import type { ReturnPolicy } from "./policies/return-eligibility.policy.ts";
import { findStaffReturn, listStaffReturns } from "./returns.repository.ts";
import { requestGuestReturn, transitionReturn } from "./returns.service.ts";
import { inspectReturnInput, receiveReturnInput, recoverReturnCostInput } from "./schemas/receive-return.schema.ts";
import { reviewReturnInput } from "./schemas/approve-return.schema.ts";
import { createGuestReturnInput, returnLineId } from "./schemas/create-return.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: accessDenied,
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};
const transitionInput = z.union([reviewReturnInput, receiveReturnInput, inspectReturnInput, recoverReturnCostInput]);
const listInput = searchablePagination.extend({
  status: z.enum(["requested", "approved", "rejected", "cancelled", "received", "inspected", "completed"]).optional(),
});

export function createAdminReturnsController(prisma: PrismaClient, policy: ReturnPolicy) {
  const list: RequestHandler = async (request, response) => {
    const query = listInput.safeParse(request.query);
    if (!query.success) { response.status(400).json(errors[400]); return; }
    response.json(await listStaffReturns(prisma, query.data));
  };
  const detail: RequestHandler = async (request, response) => {
    const id = returnLineId.safeParse(request.params.id);
    if (!id.success) { response.status(400).json(errors[400]); return; }
    const claim = await findStaffReturn(prisma, id.data);
    if (!claim) { response.status(404).json(errors[404]); return; }
    response.json(claim);
  };
  const create: RequestHandler = async (request, response) => {
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    const input = createGuestReturnInput.safeParse(request.body);
    if (!key.success || !input.success) { response.status(400).json(errors[400]); return; }
    try {
      response.json(await requestGuestReturn(prisma, response.locals.staffActor, key.data, input.data, policy));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };
  const transition: RequestHandler = async (request, response) => {
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    const id = returnLineId.safeParse(request.params.id);
    const input = transitionInput.safeParse(request.body);
    if (!key.success || !id.success || !input.success) { response.status(400).json(errors[400]); return; }
    try {
      response.json(await transitionReturn(prisma, response.locals.staffActor, key.data, id.data, input.data));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };
  return { list, detail, create, transition };
}
