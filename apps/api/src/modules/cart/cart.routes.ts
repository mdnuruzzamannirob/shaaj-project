import express from "express";
import { rateLimit } from "express-rate-limit";
import { hasValidCsrfProof } from "../../common/middleware/csrf.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createCartController } from "./cart.controller.ts";
const denied = { error: { code: "ACCESS_DENIED", message: "Access denied" } };

export function createCartRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const limit = rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: "draft-8", legacyHeaders: false });
  const controller = createCartController(prisma, config);
  router.use(limit, (request, response, next) => {
    const origin = request.get("origin");
    if (!origin || config.origins.get(origin) !== "CUSTOMER") { response.status(403).json(denied); return; }
    response.vary("Origin");
    response.set("Access-Control-Allow-Origin", origin);
    response.set("Access-Control-Allow-Credentials", "true");
    response.set("Cache-Control", "no-store");
    if (!["GET", "OPTIONS"].includes(request.method) && !hasValidCsrfProof(request, "CUSTOMER", config.key)) {
      response.status(403).json(denied); return;
    }
    next();
  });
  router.options(["/", "/items/:id", "/merge", "/recover"], (_request, response) => {
    response.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE");
    response.set("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token, Idempotency-Key");
    response.sendStatus(204);
  });
  router.get("/", controller.readCart);
  router.post("/merge", controller.mergeCart);
  router.post("/recover", express.json({ limit: "1kb" }), controller.recoverCart);
  router.put("/items/:id", express.json({ limit: "1kb" }), controller.saveItem);
  router.delete("/items/:id", controller.removeItem);
  return router;
}
