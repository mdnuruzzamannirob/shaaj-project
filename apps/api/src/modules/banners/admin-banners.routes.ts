import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { ImageStorage } from "../../infrastructure/storage/interfaces/storage-provider.interface.ts";
import { browse } from "./banners.controller.ts";

import { createAdminBannersController } from "./admin-banners.controller.ts";

export function createAdminBannersRouter(prisma: PrismaClient, config: SessionConfig, storage?: ImageStorage): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "banners.read");
  const controller = createAdminBannersController(prisma, storage);
  router.get("/", read, browse(prisma, true, storage));
  router.get("/:id", read, controller.getBanner);

  const json = express.json({ limit: "8kb" });
  router.post("/", requireStaffPermission(prisma, config, "banners.create", true), json, controller.write(false));
  router.patch("/:id", requireStaffPermission(prisma, config, "banners.update", true), json, controller.write(true));
  return router;
}
