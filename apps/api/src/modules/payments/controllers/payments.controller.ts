import { parseCookie } from "cookie";
import type { RequestHandler } from "express";
import { hasValidCsrfProof } from "../../../common/middleware/csrf.middleware.ts";
import type { SessionConfig } from "../../../config/jwt.config.ts";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import type { BkashProvider } from "../../../integrations/payment/bkash/bkash.provider.ts";
import { CartError, ownerFor } from "../../cart/cart-owner.ts";
import { orderIdempotencyKey } from "../../orders/schemas/cancel-order.schema.ts";
import { initiatePaymentInput } from "../schemas/initiate-payment.schema.ts";
import { openBkashSession, PaymentInitError } from "../services/payments.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
  503: { error: { code: "UNAVAILABLE", message: "Sandbox payment is unavailable" } },
};

export function createPaymentsController(prisma: PrismaClient, config: SessionConfig, bkash?: BkashProvider) {
  const initiate: RequestHandler = async (request, response) => {
    if (!hasValidCsrfProof(request, "CUSTOMER", config.key)) {
      response.status(403).json(errors[403]);
      return;
    }
    const key = orderIdempotencyKey.safeParse(request.get("Idempotency-Key"));
    const input = initiatePaymentInput.safeParse(request.body);
    if (!key.success || !input.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      const owner = await ownerFor(prisma, config.key, parseCookie(request.get("cookie") ?? ""));
      if (!owner) {
        response.status(403).json(errors[403]);
        return;
      }
      if (!bkash) {
        response.status(503).json(errors[503]);
        return;
      }
      response.json(await openBkashSession(prisma, bkash, owner, input.data.orderId, key.data));
    } catch (error) {
      if (error instanceof CartError) {
        response.status(403).json(errors[403]);
        return;
      }
      if (!(error instanceof PaymentInitError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };
  return { initiate };
}
