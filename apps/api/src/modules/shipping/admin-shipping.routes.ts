import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { ShippingGateways } from "./interfaces/shipping-provider.interface.ts";
import { createShipmentsController, createShippingAdminController } from "./controllers/admin-shipping.controller.ts";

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

export function createShipmentsRouter(prisma: PrismaClient, config: SessionConfig, gateways: ShippingGateways) {
  const router = express.Router();
  const controller = createShipmentsController(prisma, gateways);
  const read = requireStaffPermission(prisma, config, "shipments.read");
  router.get("/", read, controller.list);
  router.get("/:id", read, controller.detail);
  router.get("/:id/return-inspection", requireStaffPermission(prisma, config, "shipments.transition"),
    requireStaffPermission(prisma, config, "quality-control.inspect"), controller.returnInspection);
  router.post("/", requireStaffPermission(prisma, config, "shipments.create", true), express.json({ limit: "16kb" }), controller.create);
  router.post("/:id/sync", requireStaffPermission(prisma, config, "shipping.sync", true), controller.sync);
  router.post("/:id/actions", requireStaffPermission(prisma, config, "shipments.transition", true), express.json({ limit: "128kb" }), controller.transition);
  return router;
}
