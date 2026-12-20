import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createSuppliersController } from "./suppliers.controller.ts";

export function createSuppliersRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "suppliers.read");

  const controller = createSuppliersController(prisma);
  router.get("/", read, controller.listSuppliers);

  router.get("/:id", read, controller.getSupplier);

  router.get("/:id/purchases", read, requireStaffPermission(prisma, config, "purchases.read"), controller.listSupplierPurchases);

  const json = express.json({ limit: "8kb" });
  router.post("/", requireStaffPermission(prisma, config, "suppliers.create", true), json, controller.write("create"));
  router.patch("/:id", requireStaffPermission(prisma, config, "suppliers.update", true), json, controller.write("update"));
  return router;
}
