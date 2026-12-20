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
) {
  if (couponId) {
    await tx.redemption.create({ data: { couponId, orderId, status: "committed" } });
  }
  await tx.orderEvent.create({ data: { orderId, status: "confirmed", reason: "Placed with cash on delivery" } });
  await tx.cart.update({ where: { id: cartId }, data: { status: "converted" } });
}
