import { Prisma, type PrismaClient } from "../../../generated/prisma/client.ts";

export async function listSupplierInvoiceRecords(prisma: PrismaClient, where: Prisma.SupplierInvoiceWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.supplierInvoice.count({ where }),
    prisma.supplierInvoice.findMany({
      where, orderBy: [{ invoicedAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
      select: {
        id: true, supplierId: true, reference: true, total: true, status: true, invoicedAt: true,
        receipts: { select: { receiptId: true, amount: true }, orderBy: { receiptId: "asc" } },
      },
    }),
  ], { isolationLevel: "RepeatableRead" });
}
