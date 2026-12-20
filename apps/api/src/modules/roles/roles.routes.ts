import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createRolesController, updateStaffAccess } from "./roles.controller.ts";

export function createRolesRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const requireRead = requireStaffPermission(prisma, config, "roles.read");

  const controller = createRolesController(prisma);
  router.get("/", requireRead, controller.listRoles);

  router.get("/:id", requireRead, controller.getRole);

  const json = express.json({ limit: "16kb" });
  router.post("/", requireStaffPermission(prisma, config, "roles.create", true), json, updateStaffAccess(prisma, "createRole"));
  router.patch("/:id", requireStaffPermission(prisma, config, "roles.update", true), json, updateStaffAccess(prisma, "updateRole"));

  return router;
}
