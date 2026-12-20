import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createAdminCollectionsController } from "./admin-collections.controller.ts";

export function createAdminCollectionsRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const requireRead = requireStaffPermission(prisma, config, "collections.read");

  const controller = createAdminCollectionsController(prisma);
  router.get("/", requireRead, controller.listCollections);

  router.get("/:id", requireRead, controller.getCollection);

  const json = express.json({ limit: "64kb" });
  router.post("/", requireStaffPermission(prisma, config, "collections.create", true), json, controller.write(false));
  router.patch("/:id", requireStaffPermission(prisma, config, "collections.update", true), json, controller.write(true));
  return router;
}
