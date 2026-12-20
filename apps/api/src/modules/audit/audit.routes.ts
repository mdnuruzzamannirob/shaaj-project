import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createAuditController } from "./audit.controller.ts";

export function createAuditRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const requireRead = requireStaffPermission(prisma, config, "audit.read");

  const controller = createAuditController(prisma);
  router.get("/", requireRead, controller.listAudit);

  router.get("/:id", requireRead, controller.getAudit);

  return router;
}
