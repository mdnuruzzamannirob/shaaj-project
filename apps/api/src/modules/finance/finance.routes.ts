import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { inventoryValuation } from "./services/inventory-valuation.service.ts";

export function createFinanceRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  router.get("/inventory-valuation", requireStaffPermission(prisma, config, "finance.read"), async (_request, response) => {
    response.json(await inventoryValuation(prisma));
  });
  return router;
}
