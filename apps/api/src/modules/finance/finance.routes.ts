import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createFinanceController } from "./controllers/admin-finance.controller.ts";

export function createFinanceRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const controller = createFinanceController(prisma);
  router.get("/inventory-valuation", requireStaffPermission(prisma, config, "finance.read"), controller.getInventoryValuation);
  return router;
}
