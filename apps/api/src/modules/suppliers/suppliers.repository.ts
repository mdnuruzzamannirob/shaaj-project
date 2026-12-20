import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export const supplierSelection = { id: true, name: true, phone: true, email: true, active: true } as const;

export async function listSupplierRecords(prisma: PrismaClient, where: Prisma.SupplierWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.supplier.count({ where }),
    prisma.supplier.findMany({
      where, select: supplierSelection, orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: (page - 1) * limit, take: limit,
    }),
  ], { isolationLevel: "RepeatableRead" });
}

export async function findSupplierRecord(prisma: PrismaClient, id: string) {
  return prisma.supplier.findUnique({ where: { id }, select: supplierSelection });
}

export async function listSupplierPurchaseRecords(prisma: PrismaClient, supplierId: string, where: Prisma.PurchaseWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.supplier.findUnique({ where: { id: supplierId }, select: { id: true } }),
    prisma.purchase.count({ where }),
    prisma.purchase.findMany({
      where, select: { id: true, reference: true, status: true, createdAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
    }),
  ], { isolationLevel: "RepeatableRead" });
}
