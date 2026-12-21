import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { loadReturnPolicy } from "../returns/policies/return-eligibility.policy.ts";
import { createAdminExchangesController } from "./admin-exchanges.controller.ts";

export function createAdminExchangesRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  const controller = createAdminExchangesController(prisma, loadReturnPolicy(process.env));
  const read = requireStaffPermission(prisma, config, "exchanges.read");
  router.get("/", read, controller.list);
  router.get("/:id", read, controller.detail);
  router.post("/:id/actions", requireStaffPermission(prisma, config, "exchanges.transition", true),
    express.json({ limit: "4kb" }), controller.transition);
  return router;
}
