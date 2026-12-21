import type { RequestHandler } from "express";
import { z } from "zod";
import { accessDenied } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { orderIdempotencyKey } from "../orders/schemas/cancel-order.schema.ts";
import { ProcurementWriteError } from "../procurement/procurement-write.ts";
import type { ReturnPolicy } from "../returns/policies/return-eligibility.policy.ts";
import { returnLineId } from "../returns/schemas/create-return.schema.ts";
import { findStaffExchange, listStaffExchanges } from "./exchanges.repository.ts";
import { transitionExchange } from "./exchanges.service.ts";
import { replacementActionInput } from "./schemas/approve-exchange.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: accessDenied,
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};
const listInput = searchablePagination.extend({
  status: z.enum(["requested", "reserved", "rejected", "dispatched", "completed"]).optional(),
});

export function createAdminExchangesController(prisma: PrismaClient, policy: ReturnPolicy) {
  const list: RequestHandler = async (request, response) => {
    const query = listInput.safeParse(request.query);
    if (!query.success) { response.status(400).json(errors[400]); return; }
    response.json(await listStaffExchanges(prisma, query.data));
  };
  const detail: RequestHandler = async (request, response) => {
    const id = returnLineId.safeParse(request.params.id);
    if (!id.success) { response.status(400).json(errors[400]); return; }
    const exchange = await findStaffExchange(prisma, id.data);
    if (!exchange) { response.status(404).json(errors[404]); return; }
    response.json(exchange);
  };
  const transition: RequestHandler = async (request, response) => {
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    const id = returnLineId.safeParse(request.params.id);
    const input = replacementActionInput.safeParse(request.body);
    if (!key.success || !id.success || !input.success) { response.status(400).json(errors[400]); return; }
    try {
      response.json(await transitionExchange(prisma, response.locals.staffActor, key.data, id.data, input.data, policy));
    } catch (error) {
      if (!(error instanceof ProcurementWriteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };
  return { list, detail, transition };
}
