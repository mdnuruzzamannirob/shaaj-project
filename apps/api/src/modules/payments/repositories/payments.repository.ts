import type { Prisma } from "../../../generated/prisma/client.ts";

export function createCodCollection(transaction: Prisma.TransactionClient, orderId: string, total: bigint) {
  return transaction.payment.create({
    data: { orderId, provider: "cod", reference: orderId, amount: total, currency: "BDT", status: "pending" },
    select: { id: true },
  });
}

export function voidPendingCodCollection(transaction: Prisma.TransactionClient, orderId: string) {
  return transaction.payment.updateMany({
    where: { orderId, provider: "cod", status: "pending" },
    data: { status: "void" },
  });
}

export const codCollection = {
  where: { provider: "cod" },
  select: { id: true, provider: true, status: true, amount: true, currency: true },
  take: 1,
} satisfies Prisma.Order$paymentsArgs;
