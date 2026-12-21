import { parseCookie } from "cookie";
import type { RequestHandler } from "express";
import { hasValidCsrfProof } from "../../common/middleware/csrf.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { CartError, ownerFor } from "../cart/cart-owner.ts";
import type { ReturnPolicy } from "./policies/return-eligibility.policy.ts";
import { readReturnEligibility, requestReturn } from "./returns.service.ts";
import { orderIdempotencyKey } from "../orders/schemas/cancel-order.schema.ts";
import { createReturnInput, returnLineId } from "./schemas/create-return.schema.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  409: { error: { code: "CONFLICT", message: "Return quantity unavailable or retry request changed" } },
};

export function identifyReturnCustomer(prisma: PrismaClient, config: SessionConfig): RequestHandler {
  return async (request, response, next) => {
    try {
      const owner = await ownerFor(prisma, config.key, parseCookie(request.get("cookie") ?? ""));
      if (!owner?.customerId || (request.method === "POST" && !hasValidCsrfProof(request, "CUSTOMER", config.key))) {
        response.status(403).json(errors[403]);
        return;
      }
      response.locals.customerId = owner.customerId;
      next();
    } catch (error) {
      if (!(error instanceof CartError)) throw error;
      response.status(403).json(errors[403]);
    }
  };
}

export function createReturnsController(prisma: PrismaClient, policy: ReturnPolicy) {
  const eligibility: RequestHandler = async (request, response) => {
    const id = returnLineId.safeParse(request.params.lineId);
    if (!id.success) { response.status(400).json(errors[400]); return; }
    const result = await readReturnEligibility(prisma, response.locals.customerId, id.data, policy);
    if (!result) { response.status(403).json(errors[403]); return; }
    response.json(result);
  };

  const create: RequestHandler = async (request, response) => {
    const input = createReturnInput.safeParse(request.body);
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    if (!input.success || !key.success) { response.status(400).json(errors[400]); return; }
    const result = await requestReturn(prisma, response.locals.customerId, key.data, input.data, policy);
    if (result.status !== 200) { response.status(result.status).json(errors[result.status]); return; }
    response.json(result.body);
  };

  return { eligibility, create };
}
