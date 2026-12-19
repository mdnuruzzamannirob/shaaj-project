import type { z } from "zod";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { ProcurementWriteError, writeProcurement } from "../../procurement/procurement-write.ts";
import type { recordSupplierInvoiceInput } from "../schemas/record-supplier-invoice.schema.ts";

export function jsonPaisa(value: bigint): number | string {
  return value >= -BigInt(Number.MAX_SAFE_INTEGER) && value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : value.toString();
}

export async function matchSupplierInvoice(
  prisma: PrismaClient,
  actor: { userId: string; sessionId: string },
  key: string,
  data: z.infer<typeof recordSupplierInvoiceInput>,
) {
  return writeProcurement(prisma, actor, key, {
    collection: "supplier-payables", operation: "invoice", action: "supplier-invoice.match",
    targetCollection: "supplier-invoices", id: data.supplierId, data,
  }, async (transaction) => {
    const obligations = await transaction.supplierEntry.findMany({
      where: { supplierId: data.supplierId, kind: "receipt", receiptId: { in: data.receiptIds } },
      select: { receiptId: true, amount: true }, orderBy: { receiptId: "asc" },
    });
    const matches = obligations.flatMap(({ receiptId, amount }) => receiptId ? [{ receiptId, amount }] : []);
    if (matches.length !== data.receiptIds.length) throw new ProcurementWriteError(409);
    const total = obligations.reduce((sum, entry) => sum + entry.amount, 0n);
    if (total !== BigInt(data.total)) throw new ProcurementWriteError(409);
    return transaction.supplierInvoice.create({
      data: {
        supplierId: data.supplierId,
        reference: data.reference,
        total,
        status: "verified",
        invoicedAt: new Date(data.invoicedAt),
        receipts: { create: matches },
      },
      select: { id: true, status: true },
    });
  });
}
