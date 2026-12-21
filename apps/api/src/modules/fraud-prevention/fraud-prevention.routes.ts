import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createRiskRulesController } from "./controllers/admin-fraud-prevention.controller.ts";

export function createFraudPreventionRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  const controller = createRiskRulesController(prisma);
  const read = requireStaffPermission(prisma, config, "fraud-prevention.rules.read");
  const write = requireStaffPermission(prisma, config, "fraud-prevention.rules.update", true);
  router.get("/risk-rules", read, controller.list);
  router.post("/risk-rules", write, express.json({ limit: "4kb" }), controller.create);
  router.patch("/risk-rules/:id", write, express.json({ limit: "4kb" }), controller.update);
  return router;
}
