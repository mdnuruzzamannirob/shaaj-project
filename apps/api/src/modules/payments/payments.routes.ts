import express from "express";
import { rateLimit } from "express-rate-limit";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { BkashProvider } from "../../integrations/payment/bkash/bkash.provider.ts";
import { createPaymentsController } from "./controllers/payments.controller.ts";

export function createPaymentsRouter(prisma: PrismaClient, config: SessionConfig, bkash?: BkashProvider) {
  const router = express.Router();
  const controller = createPaymentsController(prisma, config, bkash);
  router.use("/init", (request, response, next) => {
    response.set("Cache-Control", "no-store");
    response.vary("Origin");
    const origin = request.get("origin");
    if (!origin || config.origins.get(origin) !== "CUSTOMER") {
      response.status(403).json({ error: { code: "ACCESS_DENIED", message: "Access denied" } });
      return;
    }
    response.set("Access-Control-Allow-Origin", origin);
    response.set("Access-Control-Allow-Credentials", "true");
    next();
  });
  router.options("/init", (_request, response) => {
    response.set("Access-Control-Allow-Methods", "POST");
    response.set("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token, Idempotency-Key");
    response.sendStatus(204);
  });
  const limit = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false });
  router.post("/init", limit, express.json({ limit: "4kb" }), controller.initiate);
  return router;
}
