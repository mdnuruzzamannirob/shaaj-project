import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createAdminCartController, createQueueCartReminderController } from "./admin-cart.controller.ts";

export function createAdminCartRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  router.get("/abandoned-carts", requireStaffPermission(prisma, config, "cart.recovery.read"), createAdminCartController(prisma));
  router.post("/abandoned-carts/:id/remind", requireStaffPermission(prisma, config, "cart.recovery.send", true),
    createQueueCartReminderController(prisma));
  return router;
}
