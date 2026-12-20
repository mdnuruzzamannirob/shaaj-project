import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createQualityControlController } from "./controllers/admin-quality-control.controller.ts";

export function createQualityControlRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "quality-control.read");
  const inspect = requireStaffPermission(prisma, config, "quality-control.inspect", true);
  const complete = requireStaffPermission(prisma, config, "quality-control.complete", true);
  const json = express.json({ limit: "8kb" });

  const controller = createQualityControlController(prisma);
  router.get("/", read, controller.listInspections);

  router.get("/:id", read, controller.getInspection);

  router.post("/", inspect, json, controller.claimInspection);

  router.post("/:id/complete", complete, json, controller.recordResult("complete"));
  router.post("/:id/cancel", inspect, json, controller.recordResult("cancel"));
  return router;
}
