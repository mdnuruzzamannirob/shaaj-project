import type { Prisma } from "../../../generated/prisma/client.ts";
import { closeAbandonedEpisodes } from "../../cart/repositories/abandoned-cart.repository.ts";
import type { CartOwner } from "../../cart/cart-owner.ts";

export function findActiveOrderCustomer(tx: Prisma.TransactionClient, customerId: string) {
  return tx.customer.findFirst({
    where: { id: customerId, user: { kind: "CUSTOMER", status: "ACTIVE" } },
    select: { id: true },
  });
}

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
  await closeAbandonedEpisodes(tx, cartId, "converted");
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
      status: true, paymentMethod: true, total: true,
      payments: { select: { id: true, provider: true, status: true, amount: true, currency: true, verifiedAt: true, transactionReference: true, reviewReason: true } },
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

export function findOrderOperationRetry(transaction: Prisma.TransactionClient, scope: string, key: string) {
  return transaction.idempotency.findUnique({ where: { scope_key: { scope, key } } });
}

export function recordOrderOperationRetry(
  transaction: Prisma.TransactionClient, data: Prisma.IdempotencyUncheckedCreateInput,
) {
  return transaction.idempotency.upsert({
    where: { scope_key: { scope: data.scope, key: data.key } },
    create: data,
    update: { requestHash: data.requestHash, result: data.result, expiresAt: data.expiresAt },
  });
}

export async function lockOrderForTransition(transaction: Prisma.TransactionClient, id: string) {
  const [order] = await transaction.$queryRaw<{ id: string }[]>`SELECT id FROM orders WHERE id = ${id}::uuid FOR UPDATE`;
  return order;
}

export function findOrderToPack(transaction: Prisma.TransactionClient, id: string) {
  return transaction.order.findUnique({ where: { id }, select: {
    id: true, status: true, riskStatus: true, paymentMethod: true, total: true,
    payments: { select: { provider: true, status: true, amount: true, currency: true, verifiedAt: true, reviewReason: true } },
    lines: { select: { quantity: true, reservations: { where: { status: "active", expiresAt: null, exchangeId: null }, select: { quantity: true } } } },
    shipments: { where: { OR: [{ status: { not: "cancelled" } }, { costIssues: { some: {} } }] }, select: { id: true } },
  } });
}
export function findPackingActor(transaction: Prisma.TransactionClient, actor: { userId: string; sessionId: string }) {
  return transaction.session.findFirst({ where: { id: actor.sessionId, userId: actor.userId, revokedAt: null, expiresAt: { gt: new Date() },
    user: { kind: "STAFF", status: "ACTIVE", roles: { some: { role: { permissions: { some: { permission: { code: "orders.transition" } } } } } } } },
    select: { id: true } });
}
export async function recordOrderPacking(transaction: Prisma.TransactionClient, id: string, reason: string) {
  await transaction.order.update({ where: { id }, data: { status: "packed" } });
  await transaction.orderEvent.create({ data: { orderId: id, status: "packed", reason } });
}
