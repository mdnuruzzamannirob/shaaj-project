import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createAdminCategoriesController } from "./admin-categories.controller.ts";

export function createAdminCategoriesRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  const json = express.json({ limit: "64kb" });
  const controller = createAdminCategoriesController(prisma);
  router.get("/categories", requireStaffPermission(prisma, config, "categories.read"), controller.listCategories);
  router.get("/categories/:id", requireStaffPermission(prisma, config, "categories.read"), controller.getCategory);
  router.post("/categories", requireStaffPermission(prisma, config, "categories.create", true), json, controller.write(false));
  router.patch("/categories/:id", requireStaffPermission(prisma, config, "categories.update", true), json, controller.write(true));
  return router;
}
