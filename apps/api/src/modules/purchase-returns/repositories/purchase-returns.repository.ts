import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";

export const selection = {
  id: true, supplierId: true, reference: true, status: true, reason: true, decisionReason: true, approvedBy: true,
  lines: { select: { lotId: true, condition: true, quantity: true, credit: true }, orderBy: [{ lotId: "asc" }, { condition: "asc" }] },
} satisfies Prisma.PurchaseReturnSelect;

export async function listPurchaseReturnRecords(prisma: PrismaClient, where: Prisma.PurchaseReturnWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.purchaseReturn.count({ where }),
    prisma.purchaseReturn.findMany({
      where, select: selection, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
    }),
  ], { isolationLevel: "RepeatableRead" });
}

export async function findPurchaseReturnRecord(prisma: PrismaClient, id: string) {
  return prisma.purchaseReturn.findUnique({ where: { id: id }, select: { ...selection, completedAt: true, handoverReference: true, completionReason: true } });
}
