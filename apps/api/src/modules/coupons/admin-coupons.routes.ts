import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createCouponsController } from "./admin-coupons.controller.ts";

export function createAdminCouponsRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "coupons.read");

  const controller = createCouponsController(prisma);
  router.get("/", read, controller.listCoupons);

  router.get("/:id", read, controller.getCoupon);

  const json = express.json({ limit: "8kb" });
  router.post("/", requireStaffPermission(prisma, config, "coupons.create", true), json, controller.write(false));
  router.patch("/:id", requireStaffPermission(prisma, config, "coupons.update", true), json, controller.write(true));
  return router;
}
