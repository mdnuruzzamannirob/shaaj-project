import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createPricingController } from "./pricing.controller.ts";

export function createPricingRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "pricing.read");

  const controller = createPricingController(prisma);
  router.get("/", read, controller.listPrices);

  router.get("/:id", read, controller.getPrice);

  const json = express.json({ limit: "16kb" });
  router.post("/", requireStaffPermission(prisma, config, "pricing.create", true), json, controller.write("create"));
  const update = requireStaffPermission(prisma, config, "pricing.update", true);
  router.patch("/batch", update, json, controller.write("batch"));
  router.patch("/:id", update, json, controller.write("update"));
  return router;
}
