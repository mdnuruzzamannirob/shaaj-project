import express from "express";
import { rateLimit } from "express-rate-limit";
import type { CheckoutPolicy } from "../../config/checkout.config.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createCheckoutController } from "./checkout.controller.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
  503: { error: { code: "UNAVAILABLE", message: "Checkout quotes are unavailable" } },
};

export function createCheckoutRouter(prisma: PrismaClient, config: SessionConfig, policy?: CheckoutPolicy) {
  const router = express.Router();
  const controller = createCheckoutController(prisma, config, policy);
  router.use("/quotes", (request, response, next) => {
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
  router.options("/quotes", (_request, response) => {
    response.set("Access-Control-Allow-Methods", "POST");
    response.set("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token, Idempotency-Key");
    response.sendStatus(204);
  });
  const limit = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: "draft-8", legacyHeaders: false });
  router.post("/quotes", limit, express.json({ limit: "4kb" }), controller.createQuote);
  return router;
}
