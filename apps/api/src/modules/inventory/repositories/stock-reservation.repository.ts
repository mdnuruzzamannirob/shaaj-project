import type { Prisma } from "../../../generated/prisma/client.ts";

export type Allocation = { lineId: string; stockId: string; quantity: number };

export async function lockOrderForReservation(transaction: Prisma.TransactionClient, orderId: string) {
  const [order] = await transaction.$queryRaw<{ status: string; expiresAt: Date | null }[]>`
    SELECT status, expires_at AS "expiresAt" FROM orders WHERE id = ${orderId}::uuid FOR UPDATE
  `;
  return order;
}

export function findOrderReservationLines(transaction: Prisma.TransactionClient, orderId: string) {
  return transaction.orderLine.findMany({
    where: { orderId }, select: { id: true, variantId: true, quantity: true }, orderBy: { id: "asc" },
  });
}

export function lockReservationWarehouses(transaction: Prisma.TransactionClient, eligibleWarehouseIds: string[]) {
  return transaction.$queryRaw<{ id: string }[]>`
    SELECT id FROM warehouses
    WHERE active AND id = ANY(${eligibleWarehouseIds}::uuid[]) ORDER BY id FOR SHARE
  `;
}

export function lockSellableBalances(transaction: Prisma.TransactionClient, warehouseIds: string[], variantIds: string[]) {
  return transaction.$queryRaw<{ id: string; variantId: string; free: number }[]>`
    SELECT id, variant_id AS "variantId", on_hand - reserved AS free FROM stock
    WHERE warehouse_id = ANY(${warehouseIds}::uuid[]) AND variant_id = ANY(${variantIds}::uuid[])
      AND on_hand > reserved
    ORDER BY id FOR UPDATE
  `;

}

export async function persistStockHold(
  transaction: Prisma.TransactionClient, orderId: string, allocations: Allocation[],
  increments: ReadonlyMap<string, number>, expiresAt: Date | null,
) {
  await transaction.reservation.createMany({
    data: allocations.map((allocation) => ({ ...allocation, status: "active", expiresAt })),
  });
  for (const [id, increment] of increments) {
    await transaction.stock.update({ where: { id }, data: { reserved: { increment } } });
  }
  await transaction.order.update({
    where: { id: orderId },
    data: expiresAt ? { expiresAt } : { status: "confirmed" },
  });
}

// Call after locking the order, as in reservation, shipment and expiry.
export async function releaseActiveStockHolds(
  transaction: Prisma.TransactionClient, orderId: string, status: "expired" | "released",
) {
  const where = { line: { orderId }, status: "active", exchangeId: null };
  const holds = await transaction.reservation.groupBy({
    by: ["stockId"], where, _sum: { quantity: true }, orderBy: { stockId: "asc" },
  });
  for (const { stockId, _sum } of holds) {
    await transaction.stock.update({
      where: { id: stockId }, data: { reserved: { decrement: _sum.quantity ?? 0 } },
    });
  }
  await transaction.reservation.updateMany({ where, data: { status } });
}
