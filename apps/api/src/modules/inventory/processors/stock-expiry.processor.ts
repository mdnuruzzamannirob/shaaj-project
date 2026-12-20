import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { releaseActiveStockHolds } from "../repositories/stock-reservation.repository.ts";

const BATCH_SIZE = 25;

export async function expireDueStockHolds(prisma: PrismaClient, now = new Date()): Promise<number> {
  for (let expired = 0; expired < BATCH_SIZE; expired += 1) {
    const released = await prisma.$transaction(async (transaction) => {
      const [order] = await transaction.$queryRaw<{ id: string }[]>`
        SELECT id FROM orders WHERE status IN ('pending', 'awaiting_payment') AND expires_at <= ${now}
        ORDER BY expires_at, id LIMIT 1 FOR UPDATE SKIP LOCKED
      `;
      if (!order) return false;

      await releaseActiveStockHolds(transaction, order.id, "expired");
      await transaction.redemption.updateMany({
        where: { orderId: order.id, status: "committed" }, data: { status: "released" },
      });
      await transaction.payment.updateMany({
        where: { orderId: order.id, provider: { in: ["bkash", "sslcommerz"] }, status: "pending" }, data: { status: "void" },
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
