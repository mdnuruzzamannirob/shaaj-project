import type { PrismaClient } from "../../../generated/prisma/client.ts";

const BATCH_SIZE = 25;

export async function expireDueStockHolds(prisma: PrismaClient, now = new Date()): Promise<number> {
  for (let expired = 0; expired < BATCH_SIZE; expired += 1) {
    const released = await prisma.$transaction(async (transaction) => {
      const [order] = await transaction.$queryRaw<{ id: string }[]>`
        SELECT id FROM orders WHERE status = 'pending' AND expires_at <= ${now}
        ORDER BY expires_at, id LIMIT 1 FOR UPDATE SKIP LOCKED
      `;
      if (!order) return false;

      const holds = await transaction.reservation.groupBy({
        by: ["stockId"],
        where: { line: { orderId: order.id }, status: "active" },
        _sum: { quantity: true },
        orderBy: { stockId: "asc" },
      });
      for (const hold of holds) {
        await transaction.stock.update({
          where: { id: hold.stockId }, data: { reserved: { decrement: hold._sum.quantity ?? 0 } },
        });
      }

      await transaction.reservation.updateMany({
        where: { line: { orderId: order.id }, status: "active" }, data: { status: "expired" },
      });
      await transaction.order.update({ where: { id: order.id }, data: { status: "expired", expiresAt: null } });
      await transaction.orderEvent.create({
        data: { orderId: order.id, status: "expired", reason: "Unpaid stock hold expired" },
      });
      return true;
    });
    if (!released) return expired;
  }
  return BATCH_SIZE;
}
