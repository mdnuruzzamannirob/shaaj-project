import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createAdminReturnsController } from "./admin-returns.controller.ts";
import { loadReturnPolicy } from "./policies/return-eligibility.policy.ts";

export function createAdminReturnsRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  const controller = createAdminReturnsController(prisma, loadReturnPolicy(process.env));
  const read = requireStaffPermission(prisma, config, "returns.read");
  const json = express.json({ limit: "4kb" });
  router.get("/", read, controller.list);
  router.get("/:id", read, controller.detail);
  router.post("/", requireStaffPermission(prisma, config, "returns.create", true), json, controller.create);
  router.post("/:id/actions", requireStaffPermission(prisma, config, "returns.transition", true), json, controller.transition);
  return router;
}
