import { Prisma, type PrismaClient } from "../../../generated/prisma/client.ts";

export async function listDamagedStockRecords(prisma: PrismaClient, where: Prisma.StockLotWhereInput, stock: Prisma.StockWhereInput, damaged: Prisma.StockLotWhereInput, page: number, limit: number) {
  return prisma.$transaction([
    prisma.stockLot.count({ where }),
    prisma.stockLot.findMany({
      where, orderBy: [{ receivedAt: "asc" }, { id: "asc" }], skip: (page - 1) * limit, take: limit,
      select: {
        id: true, damagedQty: true, unitCost: true, receiptLineId: true,
        stock: { select: { warehouseId: true, variant: { select: { sku: true } } } },
      },
    }),
    prisma.stock.aggregate({
      where: { ...stock, lots: { some: damaged } }, _sum: { onHand: true, reserved: true },
    }),
  ], { isolationLevel: "RepeatableRead" });
}
