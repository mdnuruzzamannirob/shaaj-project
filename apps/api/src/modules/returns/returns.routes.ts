import express from "express";
import { rateLimit } from "express-rate-limit";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { loadReturnPolicy } from "./policies/return-eligibility.policy.ts";
import { createReturnsController, identifyReturnCustomer } from "./returns.controller.ts";

export function createReturnAccessRouter(config: SessionConfig, paths: string[], methods = "GET, POST") {
  const router = express.Router();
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
  router.options(paths, (_request, response) => {
    response.set("Access-Control-Allow-Methods", methods);
    response.set("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token, Idempotency-Key");
    response.sendStatus(204);
  });
  router.use(rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false }));
  return router;
}

export function createReturnsRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = createReturnAccessRouter(config, ["/", "/eligibility/:lineId"]);
  const controller = createReturnsController(prisma, loadReturnPolicy(process.env));
  const identify = identifyReturnCustomer(prisma, config);
  router.get("/eligibility/:lineId", identify, controller.eligibility);
  router.post("/", identify, express.json({ limit: "4kb" }), controller.create);
  return router;
}
