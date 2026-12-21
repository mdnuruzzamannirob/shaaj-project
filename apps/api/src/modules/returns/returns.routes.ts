import express from "express";
import { rateLimit } from "express-rate-limit";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { loadReturnPolicy } from "./policies/return-eligibility.policy.ts";
import { createReturnsController } from "./returns.controller.ts";

export function createReturnsRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  const controller = createReturnsController(prisma, config, loadReturnPolicy(process.env));
  router.use((request, response, next) => {
    response.set("Cache-Control", "no-store");
    response.vary("Origin");
    const origin = request.get("origin");
    if ((!origin && request.method !== "GET") || (origin && config.origins.get(origin) !== "CUSTOMER")) {
      response.status(403).json({ error: { code: "ACCESS_DENIED", message: "Access denied" } });
      return;
    }
    if (origin) {
      response.set("Access-Control-Allow-Origin", origin);
      response.set("Access-Control-Allow-Credentials", "true");
    }
    next();
  });
  router.options(["/", "/eligibility/:lineId"], (_request, response) => {
    response.set("Access-Control-Allow-Methods", "GET, POST");
    response.set("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token, Idempotency-Key");
    response.sendStatus(204);
  });
  const limit = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false });
  router.get("/eligibility/:lineId", limit, controller.identify, controller.eligibility);
  router.post("/", limit, controller.identify, express.json({ limit: "4kb" }), controller.create);
  return router;
}
