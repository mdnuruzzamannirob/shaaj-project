import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createAdminPaymentsController } from "./controllers/admin-payments.controller.ts";

export function createAdminPaymentsRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  const controller = createAdminPaymentsController(prisma);
  const read = requireStaffPermission(prisma, config, "payments.read");
  const reconcile = requireStaffPermission(prisma, config, "payments.reconcile");
  router.get("/payments", read, controller.list);
  router.get("/payments/:id", read, controller.detail);
  router.get("/settlements", reconcile, controller.settlements);
  router.post("/payments/:id/settlements", requireStaffPermission(prisma, config, "payments.reconcile", true),
    express.json({ limit: "4kb" }), controller.recordSettlement);
  router.get("/cod-settlements", reconcile, controller.codStatements);
  router.get("/cod-settlements/:id", reconcile, controller.codStatement);
  router.post("/cod-settlements", requireStaffPermission(prisma, config, "payments.reconcile", true),
    express.json({ limit: "256kb" }), controller.createCodStatement);
  router.post("/cod-settlements/:id/reconcile", requireStaffPermission(prisma, config, "payments.reconcile", true),
    controller.reconcileStatement);
  return router;
}
