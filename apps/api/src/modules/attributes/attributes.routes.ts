import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createAttributesController } from "./attributes.controller.ts";

export function createAttributesRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  const json = express.json({ limit: "24kb" });
  const controller = createAttributesController(prisma);
  router.get("/attributes", requireStaffPermission(prisma, config, "attributes.read"), controller.listCatalog);
  router.get("/attributes/:id", requireStaffPermission(prisma, config, "attributes.read"), controller.getCatalogItem);
  router.post("/attributes", requireStaffPermission(prisma, config, "attributes.create", true), json, controller.write(false));
  router.patch("/attributes/:id", requireStaffPermission(prisma, config, "attributes.update", true), json, controller.write(true));
  return router;
}
