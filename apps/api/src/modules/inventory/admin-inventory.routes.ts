import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import { type PrismaClient } from "../../generated/prisma/client.ts";
import { createInventoryController, createMovementsController, createWarehousesController } from "./admin-inventory.controller.ts";

export function createWarehousesRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "warehouses.read");

  const controller = createWarehousesController(prisma);
  router.get("/", read, controller.listWarehouses);

  router.get("/:id", read, controller.getWarehouse);

  const json = express.json({ limit: "8kb" });
  router.post("/", requireStaffPermission(prisma, config, "warehouses.create", true), json, controller.write("create"));
  router.patch("/:id", requireStaffPermission(prisma, config, "warehouses.update", true), json, controller.write("update"));
  return router;
}

export function createInventoryRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "inventory.read");

  const controller = createInventoryController(prisma);
  router.get("/", read, controller.listStock);

  router.get("/alerts", read, controller.listAlerts);

  router.get("/damaged-stock", read, controller.listDamagedStock);

  router.get("/:id", read, controller.getStock);

  router.patch("/:id", requireStaffPermission(prisma, config, "inventory.update", true), express.json({ limit: "8kb" }), controller.updateThreshold);
  const json = express.json({ limit: "8kb" });
  router.post("/adjustments", requireStaffPermission(prisma, config, "inventory.adjust", true), json, controller.movement("adjust"));
  router.post("/transfers", requireStaffPermission(prisma, config, "inventory.transfer", true), json, controller.movement("transfer"));
  router.post("/damaged-stock/actions", requireStaffPermission(prisma, config, "inventory.damage", true), json, controller.recordDamage);
  return router;
}

export function createMovementsRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "movements.read");

  const controller = createMovementsController(prisma);
  router.get("/", read, controller.listMovements);

  router.get("/:id", read, controller.getMovement);
  return router;
}
