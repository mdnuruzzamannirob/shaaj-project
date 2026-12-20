import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createShippingAdminController } from "./controllers/admin-shipping.controller.ts";

export function createShippingAdminRouter(prisma: PrismaClient, config: SessionConfig, kind: "zones" | "shipping-methods"): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, `${kind}.read`);
  const controller = createShippingAdminController(prisma, kind);
  router.get("/", read, controller.listConfigured);
  router.get("/:id", read, controller.getConfigured);
  const json = express.json({ limit: "100kb" });
  router.post("/", requireStaffPermission(prisma, config, `${kind}.create`, true), json, controller.write("create"));
  router.patch("/:id", requireStaffPermission(prisma, config, `${kind}.update`, true), json, controller.write("update"));
  return router;
}
