import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createAdminSupportController } from "./controllers/admin-support.controller.ts";

export function createAdminSupportRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  const controller = createAdminSupportController(prisma);
  const read = requireStaffPermission(prisma, config, "support.read");
  router.get("/", read, controller.list);
  router.get("/:id", read, controller.detail);
  router.post("/:id/messages", requireStaffPermission(prisma, config, "support.reply", true),
    express.json({ limit: "32kb" }), controller.reply);
  router.patch("/:id", requireStaffPermission(prisma, config, "support.assign", true),
    express.json({ limit: "1kb" }), controller.update);
  return router;
}
