import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createFinanceController } from "./controllers/admin-finance.controller.ts";

export function createFinanceRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const controller = createFinanceController(prisma);
  const read = requireStaffPermission(prisma, config, "finance.read");
  router.get("/inventory-valuation", read, controller.getInventoryValuation);
  router.get("/overview", read, controller.getProfitLoss);
  router.get("/profit-loss", read, controller.getProfitLoss);
  router.get("/cogs", read, controller.getCogs);
  router.get("/postings", read, controller.getPostingSources);
  router.get("/expense-report", read, controller.getExpenseReport);
  return router;
}
