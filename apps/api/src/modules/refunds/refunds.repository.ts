import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

const claimSelection = {
  id: true, status: true, receivedQuantity: true, exchange: { select: { status: true } },
  line: { select: { id: true, orderId: true, quantity: true, unitPrice: true, discount: true, tax: true } },
} satisfies Prisma.ReturnClaimSelect;
export function findCustomerRefundClaim(database: Prisma.TransactionClient, id: string, customerId: string) {
  return database.returnClaim.findFirst({
    where: { id, line: { order: { customerId } } },
    select: { ...claimSelection, line: { select: { ...claimSelection.line.select,
      order: { select: { paymentMethod: true, total: true } },
    } } },
  });
}

export function findOriginalRefundPayment(database: Prisma.TransactionClient, orderId: string, provider: string, total: bigint) {
  return database.payment.findMany({
    where: { orderId, provider, amount: total, currency: "BDT", status: { in: ["paid", "partially_refunded", "refunded"] },
      ...(provider === "cod" ? { collectedAt: { not: null } } : { verifiedAt: { not: null }, transactionReference: { not: null } }) },
    select: { id: true, provider: true, amount: true },
    take: 2,
  });
}

export function createRefund(database: Prisma.TransactionClient, data: Prisma.RefundUncheckedCreateInput) {
  return database.refund.create({ data, select: { id: true } });
}

export function findPaidCancellationPayment(database: Prisma.TransactionClient, id: string) {
  return database.payment.findUnique({ where: { id }, select: {
    id: true, orderId: true, provider: true, amount: true, currency: true, status: true, verifiedAt: true,
    transactionReference: true, reviewReason: true,
    order: { select: {
      status: true, riskStatus: true, paymentMethod: true, subtotal: true, discount: true, tax: true, shipping: true, total: true,
      shipments: { where: { OR: [{ status: { not: "cancelled" } }, { costIssues: { some: {} } }] }, select: { id: true }, take: 1 },
    } },
  } });
}

export function findRefundForPayment(database: Prisma.TransactionClient, paymentId: string) {
  return database.refund.findFirst({ where: { paymentId }, select: { id: true } });
}

export function findRefundForAction(database: Prisma.TransactionClient, id: string) {
  return database.refund.findUnique({ where: { id }, select: {
    id: true, returnId: true, provider: true, amount: true, status: true, merchandiseCredit: true, shippingCredit: true, taxCredit: true,
    claim: { select: claimSelection },
    payment: { select: { id: true, amount: true, orderId: true, provider: true, currency: true, status: true, transactionReference: true,
      reference: true, collectedAt: true, verifiedAt: true, reviewReason: true,
      order: { select: { total: true, shipping: true, paymentMethod: true } },
    } },
  } });
}

export function listCommittedRefunds(database: Prisma.TransactionClient, paymentId: string, exclude?: string) {
  return database.refund.findMany({
    where: { paymentId, id: exclude ? { not: exclude } : undefined, status: { in: ["approved", "processing", "refunded"] } },
    select: { status: true, amount: true, merchandiseCredit: true, shippingCredit: true, taxCredit: true,
      claim: { select: { lineId: true, receivedQuantity: true } } },
  });
}

export function saveRefundStatus(database: Prisma.TransactionClient, id: string, data: Prisma.RefundUpdateInput) {
  return database.refund.update({ where: { id }, data, select: { id: true, status: true } });
}

export function saveRefundPaymentStatus(database: Prisma.TransactionClient, id: string, status: "refunded" | "partially_refunded") {
  return database.payment.update({ where: { id }, data: { status } });
}

const selection = {
  id: true, paymentId: true, returnId: true, amount: true, status: true, provider: true, reference: true, reason: true,
  merchandiseCredit: true, shippingCredit: true, taxCredit: true, completedAt: true,
} satisfies Prisma.RefundSelect;

export function readStaffRefund(prisma: PrismaClient, id: string) {
  return prisma.refund.findUnique({ where: { id }, select: { ...selection, decisionReason: true } });
}

export async function listRefunds(prisma: PrismaClient, query: { page: number; limit: number; q?: string; status?: string; customerId?: string }) {
  const where: Prisma.RefundWhereInput = {
    status: query.status, ...(query.customerId ? { payment: { order: { customerId: query.customerId } } } : {}),
    ...(query.q ? { OR: [
      { reference: { contains: query.q, mode: "insensitive" } },
      { payment: { order: { number: { contains: query.q, mode: "insensitive" } } } },
    ] } : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.refund.findMany({ where, select: selection, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.limit, take: query.limit }),
    prisma.refund.count({ where }),
  ], { isolationLevel: "RepeatableRead" });
  return { items, total, page: query.page, limit: query.limit };
}

export async function lockRefundPayment(database: Prisma.TransactionClient, paymentId: string) {
  const [payment] = await database.$queryRaw<{ id: string }[]>`SELECT id FROM payments WHERE id = ${paymentId}::uuid FOR UPDATE`;
  return payment;
}

export function findRefundForClaim(database: Prisma.TransactionClient, returnId: string) {
  return database.refund.findUnique({ where: { returnId }, select: { id: true } });
}
