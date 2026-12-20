import { parseCookie } from "cookie";
import type { RequestHandler } from "express";
import { z } from "zod";
import { hasValidCsrfProof } from "../../common/middleware/csrf.middleware.ts";
import type { CheckoutPolicy } from "../../config/checkout.config.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { CartError, ownerFor } from "../cart/cart-owner.ts";
import { checkoutQuoteInput } from "./schemas/create-checkout.schema.ts";
import { createCheckoutQuote, QuoteError } from "./services/checkout.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
  503: { error: { code: "UNAVAILABLE", message: "Checkout quotes are unavailable" } },
};

const keySchema = z.string().trim().min(1).max(100);

export function createCheckoutController(prisma: PrismaClient, config: SessionConfig, policy?: CheckoutPolicy) {
  const createQuote: RequestHandler = async (request, response) => {
    if (!hasValidCsrfProof(request, "CUSTOMER", config.key)) {
      response.status(403).json(errors[403]);
      return;
    }
    const key = keySchema.safeParse(request.get("Idempotency-Key"));
    const input = checkoutQuoteInput.safeParse(request.body);
    if (!key.success || !input.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      const owner = await ownerFor(prisma, config.key, parseCookie(request.get("cookie") ?? ""));
      if (!owner) throw new QuoteError(403);
      if (!policy) {
        response.status(503).json(errors[503]);
        return;
      }
      response.json(await createCheckoutQuote(prisma, owner, key.data, input.data, policy));
    } catch (error) {
      if (error instanceof CartError) {
        response.status(403).json(errors[403]);
        return;
      }
      if (!(error instanceof QuoteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  };

  return { createQuote };
}
