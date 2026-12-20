import type { RequestHandler } from "express";
import { z } from "zod";
import { accessDenied } from "../../../common/middleware/permissions.middleware.ts";
import { searchablePagination } from "../../../common/schemas/pagination.schema.ts";
import { Prisma, type PrismaClient } from "../../../generated/prisma/client.ts";
import { ProcurementWriteError } from "../../procurement/procurement-write.ts";
import { listSupplierInvoiceRecords } from "../repositories/supplier-invoice.repository.ts";
import { listBalanceRows, listSupplierEntryRecords } from "../repositories/supplier-payables.repository.ts";
import { recordSupplierInvoiceInput } from "../schemas/record-supplier-invoice.schema.ts";
import { recordSupplierPaymentInput } from "../schemas/record-supplier-payment.schema.ts";
import { jsonPaisa, matchSupplierInvoice } from "../services/supplier-payables.service.ts";
import { recordSupplierPayment } from "../services/supplier-payment.service.ts";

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

export function createSupplierPayablesController(prisma: PrismaClient) {
  const listBalances: RequestHandler = async (request, response) => {
    const parsed = invoiceQuery.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { supplierId, from, to, page, limit } = parsed.data;
    const [count, rows] = await listBalanceRows(prisma, { supplierId, from, to, page, limit });
    const items = rows.map((row) => ({
      supplierId: row.supplierId, liability: jsonPaisa(BigInt(row.liability)), paid: jsonPaisa(BigInt(row.paid)),
      credits: jsonPaisa(BigInt(row.credits)), outstanding: jsonPaisa(BigInt(row.liability) - BigInt(row.paid) - BigInt(row.credits)),
    }));
    response.json({ items, page, limit, total: count[0].total });
  };

  const listEntries: RequestHandler = async (request, response) => {
    const parsed = entryQuery.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json(errors[400]);
      return;
    }
    const { supplierId, kind, from, to, page, limit } = parsed.data;
    const where = {
      supplierId, kind, occurredAt: { gte: from ? new Date(from) : undefined, lt: to ? nextDay(to) : undefined },
    };
    const [total, rows] = await listSupplierEntryRecords(prisma, where, page, limit);
    const items = rows.map(({ evidenceRef, paymentAllocations, ...row }) => ({
      ...row, amount: jsonPaisa(row.amount), evidenceReference: evidenceRef,
      allocations: paymentAllocations.map((allocation) => ({ ...allocation, amount: jsonPaisa(allocation.amount) })),
    }));
    response.json({ items, page, limit, total });
  };

  const listInvoices: RequestHandler = async (request, response) => {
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
    const [total, rows] = await listSupplierInvoiceRecords(prisma, where, page, limit);
    const items = rows.map((row) => ({
      ...row, total: jsonPaisa(row.total),
      receipts: row.receipts.map((receipt) => ({ ...receipt, amount: jsonPaisa(receipt.amount) })),
    }));
    response.json({ items, page, limit, total });
  };

  const matchInvoice: RequestHandler = async (request, response) => {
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
  };

  const recordPayment: RequestHandler = async (request, response) => {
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
  };

  return { listBalances, listEntries, listInvoices, matchInvoice, recordPayment };
}
