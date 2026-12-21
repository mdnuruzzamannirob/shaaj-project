import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createAdminReviewsController } from "./admin-reviews.controller.ts";

export function createAdminReviewsRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  const controller = createAdminReviewsController(prisma);
  const read = requireStaffPermission(prisma, config, "reviews.read");
  router.get("/", read, controller.list);
  router.get("/:id", read, controller.detail);
  router.post("/:id/actions", requireStaffPermission(prisma, config, "reviews.transition", true),
    express.json({ limit: "4kb" }), controller.transition);
  return router;
}
