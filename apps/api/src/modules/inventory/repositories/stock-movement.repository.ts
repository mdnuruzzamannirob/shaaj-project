import { Prisma, type PrismaClient } from "../../../generated/prisma/client.ts";

export const movementSelection = {
  id: true, stockId: true, lotId: true, receiptLineId: true, kind: true, delta: true,
  reason: true, reference: true, createdAt: true, verifiedCountRef: true, verifiedCount: true,
} as const;

export async function listStockMovementRecords(prisma: PrismaClient, where: Prisma.MovementWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.movement.count({ where }),
    prisma.movement.findMany({
      where, select: movementSelection, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * limit, take: limit,
    }),
  ], { isolationLevel: "RepeatableRead" });
}

export async function findStockMovementRecord(prisma: PrismaClient, id: string) {
  return prisma.movement.findUnique({ where: { id: id }, select: movementSelection });
}
