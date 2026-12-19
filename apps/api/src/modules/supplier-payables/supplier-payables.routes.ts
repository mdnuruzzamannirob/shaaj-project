import express from "express";
import { z } from "zod";
import { accessDenied, requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { ProcurementWriteError } from "../procurement/procurement-write.ts";
import { recordSupplierInvoiceInput } from "./schemas/record-supplier-invoice.schema.ts";
import { jsonPaisa, matchSupplierInvoice } from "./services/supplier-payables.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: accessDenied,
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};
const invoiceQuery = searchablePagination.omit({ q: true }).extend({
  supplierId: z.uuid().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
}).refine(({ from, to }) => !from || !to || from <= to);

export function createSupplierPayablesRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "supplier-payables.read");

  router.get("/invoices", read, async (request, response) => {
    const parsed = invoiceQuery.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { supplierId, from, to, page, limit } = parsed.data;
    const where: Prisma.SupplierInvoiceWhereInput = {
      supplierId,
      invoicedAt: { gte: from ? new Date(from) : undefined, lte: to ? new Date(to) : undefined },
    };
    const [total, rows] = await prisma.$transaction([
      prisma.supplierInvoice.count({ where }),
      prisma.supplierInvoice.findMany({
        where, orderBy: [{ invoicedAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
        select: {
          id: true, supplierId: true, reference: true, total: true, status: true, invoicedAt: true,
          receipts: { select: { receiptId: true, amount: true }, orderBy: { receiptId: "asc" } },
        },
      }),
    ], { isolationLevel: "RepeatableRead" });
    const items = rows.map((row) => ({
      ...row, total: jsonPaisa(row.total),
      receipts: row.receipts.map((receipt) => ({ ...receipt, amount: jsonPaisa(receipt.amount) })),
    }));
    response.json({ items, page, limit, total });
  });

  router.post("/invoices", requireStaffPermission(prisma, config, "supplier-payables.invoice", true),
    express.json({ limit: "16kb" }), async (request, response) => {
      const key = z.string().trim().min(1).max(100).safeParse(request.get("Idempotency-Key"));
      const input = recordSupplierInvoiceInput.safeParse(request.body);
      if (!key.success || !input.success) {
        response.status(400).json(errors[400]);
        return;
      }
      try {
        response.json(await matchSupplierInvoice(prisma, response.locals.staffActor, key.data, input.data));
      } catch (error) {
        if (!(error instanceof ProcurementWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    },
  );
  return router;
}
