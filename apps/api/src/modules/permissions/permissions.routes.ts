import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createPermissionsController } from "./permissions.controller.ts";

export function createPermissionsRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const requireRead = requireStaffPermission(prisma, config, "permissions.read");

  const controller = createPermissionsController(prisma);
  router.get("/", requireRead, controller.listPermissions);

  router.get("/:id", requireRead, controller.getPermission);

  return router;
}
