import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { createAdminExpensesController } from "./controllers/admin-expenses.controller.ts";

export function createExpensesRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = express.Router();
  const controller = createAdminExpensesController(prisma);
  const read = requireStaffPermission(prisma, config, "expenses.read");
  const category = requireStaffPermission(prisma, config, "expenses.category", true);
  const json = express.json({ limit: "4kb" });
  router.get("/expense-categories", read, controller.categories);
  router.post("/expense-categories", category, json, controller.createCategory);
  router.patch("/expense-categories/:id", category, json, controller.updateCategory);
  router.get("/expenses", read, controller.list);
  router.get("/expenses/:id", read, controller.detail);
  router.post("/expenses", requireStaffPermission(prisma, config, "expenses.create", true), json, controller.createDraft);
  router.patch("/expenses/:id", requireStaffPermission(prisma, config, "expenses.update", true), json, controller.updateDraft);
  router.post("/expenses/:id/actions", requireStaffPermission(prisma, config, "expenses.post", true), json, controller.action);
  return router;
}
