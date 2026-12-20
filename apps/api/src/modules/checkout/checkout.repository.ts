import type { Prisma } from "../../generated/prisma/client.ts";

export function findShippingAddress(tx: Prisma.TransactionClient, customerId: string, id: string) {
  return tx.address.findFirst({
    where: { id, customerId, kind: "shipping", deletedAt: null },
    select: { locationId: true, recipient: true, street: true, phone: true },
  });
}

export function findQuoteMethod(tx: Prisma.TransactionClient, methodId: string, zoneId: string) {
  return tx.shippingMethod.findFirst({
    where: { id: methodId, zoneId, active: true },
    select: { id: true, fee: true, name: true, carrier: true },
  });
}

export function createQuoteRecord(tx: Prisma.TransactionClient, data: Prisma.QuoteUncheckedCreateInput) {
  return tx.quote.create({ data, select: { id: true } });
}

export function findCartQuote(tx: Prisma.TransactionClient, id: string, cartId: string) {
  return tx.quote.findFirst({ where: { id, cartId } });
}

export async function lockQuoteCoupon(tx: Prisma.TransactionClient, couponId: string) {
  await tx.$queryRaw`SELECT id FROM coupons WHERE id = ${couponId}::uuid FOR UPDATE`;
}
