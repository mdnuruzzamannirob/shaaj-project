import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";

export function queryShippingMethods(tx: Prisma.TransactionClient, where: Prisma.ShippingMethodWhereInput, page: number, limit: number) {
  return Promise.all([
    tx.shippingMethod.count({ where }),
    tx.shippingMethod.findMany({
      where, select: methodSelect, orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: (page - 1) * limit, take: limit,
    }),
  ]);
}

export const methodSelect = { id: true, zoneId: true, carrier: true, name: true, fee: true, active: true } as const;

export async function listConfiguredShippingMethods(prisma: PrismaClient, where: Prisma.ShippingMethodWhereInput, page: number, limit: number) {
  return prisma.$transaction([prisma.shippingMethod.count({ where }), prisma.shippingMethod.findMany({ where, select: methodSelect, orderBy: [{ name: "asc" }, { id: "asc" }], skip: (page - 1) * limit, take: limit })], { isolationLevel: "RepeatableRead" });
}

export async function findShippingMethod(prisma: PrismaClient, id: string) {
  return prisma.shippingMethod.findUnique({ where: { id: id }, select: methodSelect });
}
