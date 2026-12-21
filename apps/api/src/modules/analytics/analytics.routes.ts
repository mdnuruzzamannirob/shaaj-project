import express from "express";
import { rateLimit } from "express-rate-limit";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createAnalyticsController } from "./analytics.controller.ts";

export function createAnalyticsRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  const controller = createAnalyticsController(prisma);
  const allowReports = requireStaffPermission(prisma, config, "analytics.read");
  router.get("/sales", allowReports, controller.sales);
  router.get("/conversion", allowReports, controller.conversion);
  router.get("/products", allowReports, controller.products);
  router.get("/customers", allowReports, controller.customers);
  return router;
}

export function createVisitsRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  const limit = rateLimit({
    windowMs: 60_000,
    limit: 60,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: { code: "RATE_LIMITED", message: "Too many requests" } },
  });
  const { visit } = createAnalyticsController(prisma);
  router.use((request, response, next) => {
    response.vary("Origin");
    response.set("Cache-Control", "no-store");
    const origin = request.get("origin");
    if (origin && config.origins.get(origin) !== "CUSTOMER") {
      response.status(403).json({ error: { code: "ACCESS_DENIED", message: "Access denied" } });
      return;
    }
    if (origin) response.set("Access-Control-Allow-Origin", origin);
    next();
  });
  router.options("/", (_request, response) => {
    response.set("Access-Control-Allow-Methods", "POST");
    response.set("Access-Control-Allow-Headers", "Content-Type");
    response.sendStatus(204);
  });
  router.post("/", limit, express.json({ limit: "1kb" }), visit);
  return router;
}
