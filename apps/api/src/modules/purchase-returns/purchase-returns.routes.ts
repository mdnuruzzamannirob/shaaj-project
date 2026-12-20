import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createPurchaseReturnsController } from "./controllers/admin-purchase-returns.controller.ts";

export function createPurchaseReturnsRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "purchase-returns.read");
  const json = express.json({ limit: "16kb" });

  const controller = createPurchaseReturnsController(prisma);
  router.get("/", read, controller.listReturns);

  router.get("/:id", read, controller.getReturn);

  router.post("/", requireStaffPermission(prisma, config, "purchase-returns.create", true), json, controller.createReturn);

  router.post("/:id/actions", requireStaffPermission(prisma, config, "purchase-returns.transition", true), json, controller.transitionReturn);
  return router;
}
