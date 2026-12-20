import express from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { hasValidCsrfProof } from "../../common/middleware/csrf.middleware.ts";
import type { CheckoutPolicy } from "../../config/checkout.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { CartError, ownerFor } from "../cart/cart-owner.ts";
import { placeOrderInput } from "../checkout/schemas/place-order.schema.ts";
import { QuoteError } from "../checkout/services/checkout.service.ts";
import { StockReservationError } from "../inventory/services/stock-reservation.service.ts";
import { placeOrder } from "./services/order-placement.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
  503: { error: { code: "UNAVAILABLE", message: "Order placement is unavailable" } },
};
const keySchema = z.string().trim().min(1).max(100);

export function createOrdersRouter(prisma: PrismaClient, config: SessionConfig, policy?: CheckoutPolicy) {
  const router = express.Router();
  router.use((request, response, next) => {
    response.set("Cache-Control", "no-store");
    response.vary("Origin");
    const origin = request.get("origin");
    if (!origin || config.origins.get(origin) !== "CUSTOMER") {
      response.status(403).json(errors[403]);
      return;
    }
    response.set("Access-Control-Allow-Origin", origin);
    response.set("Access-Control-Allow-Credentials", "true");
    next();
  });
  router.options("/", (_request, response) => {
    response.set("Access-Control-Allow-Methods", "POST");
    response.set("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token, Idempotency-Key");
    response.sendStatus(204);
  });
  const limit = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false });
  router.post("/", limit, express.json({ limit: "4kb" }), async (request, response) => {
    if (!hasValidCsrfProof(request, "CUSTOMER", config.key)) {
      response.status(403).json(errors[403]);
      return;
    }
    const key = keySchema.safeParse(request.get("Idempotency-Key"));
    const input = placeOrderInput.safeParse(request.body);
    if (!key.success || !input.success) {
      response.status(400).json(errors[400]);
      return;
    }
    try {
      const owner = await ownerFor(request, prisma, config);
      if (!owner) throw new QuoteError(403);
      if (!policy) {
        response.status(503).json(errors[503]);
        return;
      }
      const locale = request.acceptsLanguages("en", "bn") === "bn" ? "bn" : "en";
      response.json(await placeOrder(prisma, owner, key.data, input.data, policy, locale));
    } catch (error) {
      if (error instanceof CartError) {
        response.status(403).json(errors[403]);
        return;
      }
      if (error instanceof StockReservationError) {
        response.status(409).json(errors[409]);
        return;
      }
      if (!(error instanceof QuoteError)) throw error;
      response.status(error.status).json(errors[error.status]);
    }
  });
  return router;
}
