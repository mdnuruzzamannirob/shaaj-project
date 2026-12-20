import express from "express";
import { requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import { type PrismaClient } from "../../generated/prisma/client.ts";
import { createSupplierPayablesController } from "./controllers/admin-supplier-payables.controller.ts";

export function createSupplierPayablesRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "supplier-payables.read");

  const controller = createSupplierPayablesController(prisma);
  router.get("/", read, controller.listBalances);

  router.get("/entries", read, controller.listEntries);

  router.get("/invoices", read, controller.listInvoices);

  router.post("/invoices", requireStaffPermission(prisma, config, "supplier-payables.invoice", true),
    express.json({ limit: "16kb" }), controller.matchInvoice,
  );
  router.post("/payments", requireStaffPermission(prisma, config, "supplier-payables.pay", true),
    express.json({ limit: "16kb" }), controller.recordPayment,
  );
  return router;
}
