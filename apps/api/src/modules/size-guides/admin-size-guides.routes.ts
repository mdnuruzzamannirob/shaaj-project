import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { browse } from "./size-guides.controller.ts";

import { createAdminSizeGuidesController } from "./admin-size-guides.controller.ts";

export function createAdminSizeGuidesRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const requireRead = requireStaffPermission(prisma, config, "size-guides.read");
  const controller = createAdminSizeGuidesController(prisma);
  router.get("/", requireRead, browse(prisma, true));

  router.get("/:id", requireRead, controller.getSizeGuide);

  const json = express.json({ limit: "64kb" });
  router.post("/", requireStaffPermission(prisma, config, "size-guides.create", true), json, controller.write(false));
  router.patch("/:id", requireStaffPermission(prisma, config, "size-guides.update", true), json, controller.write(true));
  return router;
}
