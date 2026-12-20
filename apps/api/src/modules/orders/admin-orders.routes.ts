import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createAdminOrdersController } from "./controllers/admin-orders.controller.ts";

export function createAdminOrdersRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  const controller = createAdminOrdersController(prisma);
  const canRead = requireStaffPermission(prisma, config, "orders.read");
  router.get("/:id", canRead, controller.getDetail);
  router.get("/:id/invoice", canRead, controller.getInvoice);
  router.post("/:id/actions", requireStaffPermission(prisma, config, "orders.transition", true),
    express.json({ limit: "4kb" }), controller.updateStatus);
  return router;
}
