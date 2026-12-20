import { Prisma, type PrismaClient } from "../../../generated/prisma/client.ts";

export const warehouseSelection = { id: true, name: true, code: true, active: true } as const;

export async function listWarehouseRecords(prisma: PrismaClient, where: Prisma.WarehouseWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.warehouse.count({ where }),
    prisma.warehouse.findMany({
      where, select: warehouseSelection, orderBy: { code: "asc" }, skip: (page - 1) * limit, take: limit,
    }),
  ], { isolationLevel: "RepeatableRead" });
}

export async function findWarehouseRecord(prisma: PrismaClient, id: string) {
  return prisma.warehouse.findUnique({ where: { id: id }, select: warehouseSelection });
}
