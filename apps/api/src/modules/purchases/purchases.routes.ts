import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createPurchasesController } from "./purchases.controller.ts";

export function createPurchasesRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "purchases.read");

  const controller = createPurchasesController(prisma);
  router.get("/", read, controller.listPurchases);

  router.get("/:id", read, controller.getPurchase);

  const json = express.json({ limit: "32kb" });
  router.post("/", requireStaffPermission(prisma, config, "purchases.create", true), json, controller.write(false));
  router.patch("/:id", requireStaffPermission(prisma, config, "purchases.update", true), json, controller.write(true));
  router.post("/:id/confirm", requireStaffPermission(prisma, config, "purchases.confirm", true), json, controller.confirmPurchase);
  router.post("/:id/receipts", requireStaffPermission(prisma, config, "purchases.receive", true), json, controller.receivePurchase);
  return router;
}
