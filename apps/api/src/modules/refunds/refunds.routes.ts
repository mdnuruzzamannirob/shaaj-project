import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { identifyReturnCustomer } from "../returns/returns.controller.ts";
import { createReturnAccessRouter } from "../returns/returns.routes.ts";
import { createRefundsController } from "./refunds.controller.ts";

export function createRefundsRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = createReturnAccessRouter(config, ["/"]);
  router.post("/", identifyReturnCustomer(prisma, config), express.json({ limit: "4kb" }), createRefundsController(prisma).create);
  return router;
}

export function createCustomerRefundsRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = createReturnAccessRouter(config, ["/"]);
  router.get("/", identifyReturnCustomer(prisma, config), createRefundsController(prisma).own);
  return router;
}

export function createAdminRefundsRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "refunds.read");
  const controller = createRefundsController(prisma);
  router.post("/", requireStaffPermission(prisma, config, "refunds.create", true),
    express.json({ limit: "4kb" }), controller.startPaidCancellation);
  router.get("/", read, controller.list);
  router.get("/:id", read, controller.detail);
  router.post("/:id/actions", requireStaffPermission(prisma, config, "refunds.transition", true),
    express.json({ limit: "4kb" }), controller.transition);
  return router;
}
