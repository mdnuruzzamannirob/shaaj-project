import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createVariantsController } from "./variants.controller.ts";

export function createVariantsRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  const json = express.json({ limit: "24kb" });
  const controller = createVariantsController(prisma);
  router.get("/variants", requireStaffPermission(prisma, config, "variants.read"), controller.listCatalog);
  router.get("/variants/:id", requireStaffPermission(prisma, config, "variants.read"), controller.getCatalogItem);
  router.post("/variants", requireStaffPermission(prisma, config, "variants.create", true), json, controller.write(false));
  router.patch("/variants/:id", requireStaffPermission(prisma, config, "variants.update", true), json, controller.write(true));
  return router;
}
