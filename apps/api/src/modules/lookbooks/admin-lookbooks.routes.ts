import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { ImageStorage } from "../../infrastructure/storage/interfaces/storage-provider.interface.ts";
import { writeLookbook } from "./admin-lookbooks.controller.ts";
import { createLookbooksController } from "./lookbooks.controller.ts";

export function createAdminLookbooksRouter(prisma: PrismaClient, storage: ImageStorage | undefined, config: SessionConfig) {
  const router = express.Router();
  const controller = createLookbooksController(prisma, storage, true);
  const read = requireStaffPermission(prisma, config, "lookbooks.read");
  const json = express.json({ limit: "48kb" });
  router.get("/", read, controller.listLookbooks);
  router.get("/:reference", read, controller.getLookbook);
  router.post("/", requireStaffPermission(prisma, config, "lookbooks.create", true), json, writeLookbook(prisma, false));
  router.patch("/:id", requireStaffPermission(prisma, config, "lookbooks.update", true), json, writeLookbook(prisma, true));
  return router;
}
