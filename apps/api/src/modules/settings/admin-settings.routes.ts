import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createAdminSettingsController } from "./admin-settings.controller.ts";

export function createAdminSettingsRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const requireRead = requireStaffPermission(prisma, config, "settings.read");

  const controller = createAdminSettingsController(prisma);
  router.get("/", requireRead, controller.listSettings);

  router.get("/:id", requireRead, controller.getSetting);

  const json = express.json({ limit: "128kb" });
  router.post("/", requireStaffPermission(prisma, config, "settings.create", true), json, controller.write(false));
  router.patch("/:id", requireStaffPermission(prisma, config, "settings.update", true), json, controller.write(true));
  return router;
}
