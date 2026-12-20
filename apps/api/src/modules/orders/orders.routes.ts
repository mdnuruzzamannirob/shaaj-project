import express from "express";
import { rateLimit } from "express-rate-limit";
import type { CheckoutPolicy } from "../../config/checkout.config.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createOrdersController } from "./controllers/orders.controller.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: { error: { code: "ACCESS_DENIED", message: "Access denied" } },
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
  503: { error: { code: "UNAVAILABLE", message: "Order placement is unavailable" } },
};

export function createOrdersRouter(prisma: PrismaClient, config: SessionConfig, policy?: CheckoutPolicy) {
  const router = express.Router();
  const controller = createOrdersController(prisma, config, policy);
  router.use((request, response, next) => {
    response.set("Cache-Control", "no-store");
    response.vary("Origin");
    const origin = request.get("origin");
    if ((!origin && request.method === "POST") || (origin && config.origins.get(origin) !== "CUSTOMER")) {
      response.status(403).json(errors[403]);
      return;
    }
    if (origin) {
      response.set("Access-Control-Allow-Origin", origin);
      response.set("Access-Control-Allow-Credentials", "true");
    }
    next();
  });
  router.options(["/", "/:id/cancel"], (_request, response) => {
    response.set("Access-Control-Allow-Methods", "POST");
    response.set("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token, Idempotency-Key");
    response.sendStatus(204);
  });
  const limit = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false });
  router.post("/", limit, express.json({ limit: "4kb" }), controller.place);
  router.post("/:id/cancel", limit, express.json({ limit: "4kb" }), controller.cancel);
  router.get("/:id", limit, controller.getReceipt);
  router.get("/:id/invoice", limit, controller.getInvoice);
  return router;
}
