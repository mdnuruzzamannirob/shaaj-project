import express from "express";
import { z } from "zod";
import { accessDenied, requireStaffPermission } from "../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../common/schemas/pagination.schema.ts";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.ts";
import type { SessionConfig } from "../auth/session.routes.ts";
import { ProcurementWriteError } from "../procurement/procurement-write.ts";
import { recordSupplierInvoiceInput } from "./schemas/record-supplier-invoice.schema.ts";
import { recordSupplierPaymentInput } from "./schemas/record-supplier-payment.schema.ts";
import { recordSupplierPayment } from "./services/supplier-payment.service.ts";
import { jsonPaisa, matchSupplierInvoice } from "./services/supplier-payables.service.ts";

const errors = {
  400: { error: { code: "INVALID_INPUT", message: "Check request fields" } },
  403: accessDenied,
  404: { error: { code: "NOT_FOUND", message: "Record unavailable" } },
  409: { error: { code: "CONFLICT", message: "Refresh before retrying" } },
};
const dateQuery = searchablePagination.omit({ q: true }).extend({
  supplierId: z.uuid().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});
const orderedDates = ({ from, to }: { from?: string; to?: string }) => !from || !to || from <= to;
const invoiceQuery = dateQuery.refine(orderedDates);
const entryQuery = dateQuery.extend({ kind: z.enum(["receipt", "payment", "credit"]).optional() }).refine(orderedDates);
const nextDay = (day: string) => new Date(new Date(day).getTime() + 86_400_000);
const idempotencyKey = z.string().trim().min(1).max(100);

export function createSupplierPayablesRouter(prisma: PrismaClient, config: SessionConfig): express.Router {
  const router = express.Router();
  const read = requireStaffPermission(prisma, config, "supplier-payables.read");

  router.get("/", read, async (request, response) => {
    const parsed = invoiceQuery.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { supplierId, from, to, page, limit } = parsed.data;
    const supplier = supplierId ? Prisma.sql`AND supplier_id = ${supplierId}::uuid` : Prisma.empty;
    const lower = from ? Prisma.sql`AND occurred_at >= ${new Date(from)}` : Prisma.empty;
    const upper = to ? Prisma.sql`AND occurred_at < ${nextDay(to)}` : Prisma.empty;
    const totals = Prisma.sql`
      SELECT supplier_id AS "supplierId",
             COALESCE(SUM(amount) FILTER (WHERE kind = 'receipt'), 0)::text AS liability,
             COALESCE(SUM(amount) FILTER (WHERE kind = 'payment'), 0)::text AS paid,
             COALESCE(SUM(amount) FILTER (WHERE kind = 'credit'), 0)::text AS credits
      FROM supplier_entries
      WHERE kind IN ('receipt', 'payment', 'credit') ${supplier} ${lower} ${upper}
      GROUP BY supplier_id
    `;
    const [count, rows] = await prisma.$transaction([
      prisma.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total FROM (${totals}) AS balances`,
      prisma.$queryRaw<{ supplierId: string; liability: string; paid: string; credits: string }[]>`
        SELECT * FROM (${totals}) AS balances ORDER BY "supplierId" OFFSET ${(page - 1) * limit} LIMIT ${limit}
      `,
    ], { isolationLevel: "RepeatableRead" });
    const items = rows.map((row) => ({
      supplierId: row.supplierId, liability: jsonPaisa(BigInt(row.liability)), paid: jsonPaisa(BigInt(row.paid)),
      credits: jsonPaisa(BigInt(row.credits)), outstanding: jsonPaisa(BigInt(row.liability) - BigInt(row.paid) - BigInt(row.credits)),
    }));
    response.json({ items, page, limit, total: count[0].total });
  });

  router.get("/entries", read, async (request, response) => {
    const parsed = entryQuery.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { supplierId, kind, from, to, page, limit } = parsed.data;
    const where = {
      supplierId, kind, occurredAt: { gte: from ? new Date(from) : undefined, lt: to ? nextDay(to) : undefined },
    };
    const [total, rows] = await prisma.$transaction([
      prisma.supplierEntry.count({ where }),
      prisma.supplierEntry.findMany({
        where, orderBy: [{ occurredAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
        select: {
          id: true, supplierId: true, kind: true, amount: true, reference: true, occurredAt: true, evidenceRef: true,
          paymentAllocations: { select: { receiptEntryId: true, amount: true }, orderBy: { receiptEntryId: "asc" } },
        },
      }),
    ], { isolationLevel: "RepeatableRead" });
    const items = rows.map(({ evidenceRef, paymentAllocations, ...row }) => ({
      ...row, amount: jsonPaisa(row.amount), evidenceReference: evidenceRef,
      allocations: paymentAllocations.map((allocation) => ({ ...allocation, amount: jsonPaisa(allocation.amount) })),
    }));
    response.json({ items, page, limit, total });
  });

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
      const key = idempotencyKey.safeParse(request.get("Idempotency-Key"));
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
  router.post("/payments", requireStaffPermission(prisma, config, "supplier-payables.pay", true),
    express.json({ limit: "16kb" }), async (request, response) => {
      const key = idempotencyKey.safeParse(request.get("Idempotency-Key"));
      const input = recordSupplierPaymentInput.safeParse(request.body);
      if (!key.success || !input.success) {
        response.status(400).json(errors[400]);
        return;
      }
      try {
        response.json(await recordSupplierPayment(prisma, response.locals.staffActor, key.data, input.data));
      } catch (error) {
        if (!(error instanceof ProcurementWriteError)) throw error;
        response.status(error.status).json(errors[error.status]);
      }
    },
  );
  return router;
}
