import type { Prisma } from "../../../generated/prisma/client.ts";
import type { CartOwner } from "../../cart/cart-owner.ts";

export function findPlacedOrder(tx: Prisma.TransactionClient, quoteId: string, owner: CartOwner) {
  return tx.order.findFirst({ where: { quoteId, ...owner }, select: { id: true } });
}

export function readOrderLineMetadata(tx: Prisma.TransactionClient, variantIds: string[]) {
  return tx.variant.findMany({
    where: { id: { in: variantIds } },
    select: { id: true, options: true, product: { select: { names: true } } },
  });
}

export function writeOrderSnapshot(tx: Prisma.TransactionClient, data: Prisma.OrderUncheckedCreateInput) {
  return tx.order.create({ data, select: { id: true, number: true } });
}

export async function recordPlacedOrder(
  tx: Prisma.TransactionClient, orderId: string, cartId: string, couponId: string | null,
  status: "confirmed" | "awaiting_payment",
) {
  if (couponId) {
    await tx.redemption.create({ data: { couponId, orderId, status: "committed" } });
  }
  if (status === "awaiting_payment") await tx.order.update({ where: { id: orderId }, data: { status } });
  await tx.orderEvent.create({
    data: { orderId, status, reason: status === "confirmed" ? "Placed with cash on delivery" : "Waiting for payment" },
  });
  await tx.cart.update({ where: { id: cartId }, data: { status: "converted" } });
}

export async function lockCheckoutOrder(transaction: Prisma.TransactionClient, id: string) {
  const [order] = await transaction.$queryRaw<{ id: string }[]>`
    SELECT id FROM orders WHERE id = ${id}::uuid AND quote_id IS NOT NULL FOR UPDATE
  `;
  return order;
}

export function findOrderToCancel(transaction: Prisma.TransactionClient, id: string, access: Prisma.OrderWhereInput) {
  return transaction.order.findFirst({
    where: { ...access, id },
    select: {
      status: true, paymentMethod: true,
      payments: { where: { provider: "cod" }, take: 1, select: { status: true } },
      shipments: {
        where: { OR: [{ status: { not: "cancelled" } }, { costIssues: { some: {} } }] },
        take: 1,
        select: { id: true },
      },
    },
  });
}

export async function recordOrderCancellation(transaction: Prisma.TransactionClient, id: string, reason: string) {
  await transaction.order.update({ where: { id }, data: { status: "cancelled", expiresAt: null } });
  await transaction.orderEvent.create({ data: { orderId: id, status: "cancelled", reason } });
  await transaction.redemption.updateMany({ where: { orderId: id, status: "committed" }, data: { status: "released" } });
}

export function findCancellationRetry(transaction: Prisma.TransactionClient, scope: string, key: string) {
  return transaction.idempotency.findUnique({ where: { scope_key: { scope, key } } });
}

export function recordCancellationRetry(
  transaction: Prisma.TransactionClient, data: Prisma.IdempotencyUncheckedCreateInput,
) {
  return transaction.idempotency.upsert({
    where: { scope_key: { scope: data.scope, key: data.key } },
    create: data,
    update: { requestHash: data.requestHash, result: data.result, expiresAt: data.expiresAt },
  });
}
