import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export const selection = {
  id: true, supplierId: true, reference: true, status: true,
  lineItems: { select: { id: true, variantId: true, quantity: true, cost: true }, orderBy: { variantId: "asc" } },
} satisfies Prisma.PurchaseSelect;

export async function listPurchaseRecords(prisma: PrismaClient, where: Prisma.PurchaseWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.purchase.count({ where }),
    prisma.purchase.findMany({
      where, select: selection, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * limit, take: limit,
    }),
  ], { isolationLevel: "RepeatableRead" });
}

export async function findPurchaseWithLines(prisma: PrismaClient, id: string) {
  return prisma.$transaction([
    prisma.purchase.findUnique({ where: { id: id }, select: selection }),
  ], { isolationLevel: "RepeatableRead" });
}
