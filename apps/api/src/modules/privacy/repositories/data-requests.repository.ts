import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { reviewRequestFields } from "../dto/data-request-response.dto.ts";

export async function lockVerifiedCustomer(tx: Prisma.TransactionClient, userId: string) {
  const [customer] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM customers WHERE user_id = ${userId}::uuid FOR UPDATE
  `;
  return customer && await tx.user.findFirst({
    where: { id: userId, kind: "CUSTOMER", status: "ACTIVE", verifiedAt: { not: null } },
    select: { id: true },
  }) ? customer : undefined;
}

export async function lockDataRequest(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM data_requests WHERE id = ${id}::uuid FOR UPDATE`;
  return tx.dataRequest.findUnique({ where: { id } });
}

export function findCompletedAccess(tx: Prisma.TransactionClient, id: string, userId: string) {
  return tx.dataRequest.findFirst({
    where: { id, kind: "access", status: "completed", customer: {
      userId, user: { status: "ACTIVE", verifiedAt: { not: null } },
    } },
    select: { customerId: true },
  });
}

export function readDataRequest(prisma: PrismaClient, id: string) {
  return prisma.dataRequest.findUnique({ where: { id }, select: reviewRequestFields });
}

export function listDataRequests(
  prisma: PrismaClient, where: Prisma.DataRequestWhereInput, page: number, limit: number, ownerOnly = false,
) {
  return prisma.$transaction(async (tx) => {
    const [items, total] = await Promise.all([
      tx.dataRequest.findMany({
        where, select: ownerOnly ? { id: true, kind: true, status: true } : reviewRequestFields,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit, take: limit,
      }),
      tx.dataRequest.count({ where }),
    ]);
    return { items, total, page, limit };
  }, { isolationLevel: "RepeatableRead" });
}

export function findRequestReplay(tx: Prisma.TransactionClient, customerId: string, requestKey: string) {
  return tx.dataRequest.findUnique({ where: { customerId_requestKey: { customerId, requestKey } } });
}

export function findActiveRequest(tx: Prisma.TransactionClient, customerId: string, kind: string) {
  return tx.dataRequest.findFirst({
    where: { customerId, kind, status: { in: ["pending", "processing"] } }, select: { id: true },
  });
}

export function createDataRequest(tx: Prisma.TransactionClient, customerId: string, kind: string, requestKey: string) {
  return tx.dataRequest.create({
    data: { customerId, kind, requestKey, reason: "Submitted by verified customer" },
  });
}

export function updateRequestResolution(
  tx: Prisma.TransactionClient, id: string,
  data: { status: string; reason: string; reviewerId: string; resolveKey: string; resolvedAt: Date },
) {
  return tx.dataRequest.update({ where: { id }, data });
}

export function readScopedExport(tx: Prisma.TransactionClient, customerId: string, userId: string) {
  return tx.customer.findUniqueOrThrow({
    where: { id: customerId, userId },
    select: {
      name: true, phone: true, locale: true,
      user: { select: { email: true, createdAt: true, verifiedAt: true } },
      addresses: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { kind: true, street: true, locationId: true, isDefault: true, deletedAt: true },
      },
      orders: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          number: true, createdAt: true, status: true, paymentMethod: true,
          subtotal: true, discount: true, tax: true, shipping: true, total: true,
          lines: {
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            select: { sku: true, name: true, quantity: true, unitPrice: true, discount: true, tax: true },
          },
        },
      },
      supportTickets: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { subject: true, status: true, createdAt: true, messages: {
          where: { authorId: userId },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: { body: true, createdAt: true },
        } },
      },
      consents: {
        orderBy: { sequence: "asc" },
        select: { purpose: true, policyVersion: true, granted: true, recordedAt: true },
      },
    },
  });
}
