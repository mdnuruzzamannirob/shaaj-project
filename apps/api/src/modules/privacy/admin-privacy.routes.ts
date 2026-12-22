import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createAdminPrivacyController } from "./controllers/admin-privacy.controller.ts";

export function createAdminPrivacyRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  const controller = createAdminPrivacyController(prisma);
  const read = requireStaffPermission(prisma, config, "privacy.review");
  router.get("/", read, controller.list);
  router.get("/:id", read, controller.detail);
  router.post("/:id/actions", requireStaffPermission(prisma, config, "privacy.resolve", true),
    express.json({ limit: "2kb" }), controller.resolve);
  return router;
}
