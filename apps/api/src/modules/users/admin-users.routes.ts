import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { updateStaffAccess } from "../roles/roles.controller.ts";
import { createStaffController } from "./admin-users.controller.ts";

export function createStaffRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const requireRead = requireStaffPermission(prisma, config, "users.read");

  const controller = createStaffController(prisma);
  router.get("/", requireRead, controller.listStaff);

  router.get("/:id", requireRead, controller.getStaff);

  router.patch(
    "/:id",
    requireStaffPermission(prisma, config, "users.update", true),
    express.json({ limit: "16kb" }),
    updateStaffAccess(prisma, "updateStaff"),
  );
  return router;
}
