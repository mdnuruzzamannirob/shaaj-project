import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createAnalyticsController } from "./analytics.controller.ts";

export function createAnalyticsRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  const controller = createAnalyticsController(prisma);
  router.get("/sales", requireStaffPermission(prisma, config, "analytics.read"), controller.sales);
  return router;
}
