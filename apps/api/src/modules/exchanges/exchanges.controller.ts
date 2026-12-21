import type { RequestHandler } from "express";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { orderIdempotencyKey } from "../orders/schemas/cancel-order.schema.ts";
import type { ReturnPolicy } from "../returns/policies/return-eligibility.policy.ts";
import { listCustomerExchanges } from "./exchanges.repository.ts";
import { requestExchange } from "./exchanges.service.ts";
import { createExchangeInput } from "./schemas/create-exchange.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  409: { error: { code: "CONFLICT", message: "Replacement or return quantity unavailable" } },
};

export function createExchangeController(prisma: PrismaClient, policy: ReturnPolicy): RequestHandler {
  return async (request, response) => {
    const input = createExchangeInput.safeParse(request.body);
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    if (!input.success || !key.success) { response.status(400).json(errors[400]); return; }
    const result = await requestExchange(prisma, response.locals.customerId, key.data, input.data, policy);
    if (result.status !== 200) { response.status(result.status).json(errors[result.status]); return; }
    response.json(result.body);
  };
}


const pagination = searchablePagination.omit({ q: true });

export function createExchangeTrackingController(prisma: PrismaClient): RequestHandler {
  return async (request, response) => {
    const parsed = pagination.safeParse(request.query);
    if (!parsed.success) { response.status(400).json(errors[400]); return; }
    const { page, limit } = parsed.data;
    response.json(await listCustomerExchanges(prisma, response.locals.customerId, page, limit));
  };
}
