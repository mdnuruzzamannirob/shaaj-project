import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export function readNotificationPreferences(database: Prisma.TransactionClient, customerId: string) {
  return database.customer.findUnique({ where: { id: customerId }, select: { preferences: true } });
}

export async function lockNotificationPreferences(database: Prisma.TransactionClient, customerId: string) {
  const [record] = await database.$queryRaw<{ preferences: Prisma.JsonValue }[]>`
    SELECT preferences FROM customers WHERE id = ${customerId}::uuid FOR UPDATE
  `;
  return record;
}

export function saveNotificationPreferences(database: Prisma.TransactionClient, customerId: string, preferences: Prisma.InputJsonObject) {
  return database.customer.update({ where: { id: customerId }, data: { preferences } });
}

export function readNotificationRecipient(database: Prisma.TransactionClient, userId: string) {
  return database.customer.findFirst({
    where: { userId, user: { status: "ACTIVE", verifiedAt: { not: null } } },
    select: { phone: true, preferences: true, user: { select: { email: true } } },
  });
}

export function insertNotification(database: Prisma.TransactionClient, userId: string, sourceKey: string, message: string,
  channel: "sms" | "email" | "in_app") {
  return database.notification.createMany({
    data: { channel, status: channel === "in_app" ? "available" : "queued", userId, eventKey: `${channel}:${userId}:${sourceKey}`, message },
    skipDuplicates: true,
  });
}

export async function claimQueuedNotification(database: Prisma.TransactionClient, channel: "sms" | "email") {
  const [notice] = await database.$queryRaw<{ id: string; userId: string | null; message: string; attempts: number }[]>`
    WITH next AS (
      SELECT id FROM notifications WHERE channel = ${channel} AND status = 'queued' AND (next_attempt_at IS NULL OR next_attempt_at <= CURRENT_TIMESTAMP)
      ORDER BY created_at, id FOR UPDATE SKIP LOCKED LIMIT 1
    )
    UPDATE notifications n SET status = 'sending', updated_at = CURRENT_TIMESTAMP, attempts = n.attempts + 1, next_attempt_at = NULL FROM next
    WHERE n.id = next.id RETURNING n.id, n.user_id AS "userId", n.message, n.attempts
  `;
  return notice;
}

export function finishNotification(database: Prisma.TransactionClient, id: string, channel: "sms" | "email",
  data: { status: string; providerReference?: string; providerStatus?: string; nextAttemptAt?: Date }) {
  return database.notification.updateMany({ where: { id, channel, status: "sending" }, data });
}

export function flagStaleNotifications(database: Prisma.TransactionClient, channel: "sms" | "email", cutoff: Date) {
  return database.notification.updateMany({
    where: { channel, status: "sending", updatedAt: { lte: cutoff } }, data: { status: "review" },
  });
}


export function readOrderNotificationTarget(database: Prisma.TransactionClient, orderId: string) {
  return database.order.findUnique({ where: { id: orderId }, select: {
    number: true, customer: { select: { userId: true, preferences: true, user: { select: { status: true, verifiedAt: true } } } },
  } });
}

export async function listCustomerNotices(prisma: PrismaClient, customerId: string, page: number, limit: number) {
  const where = { channel: "in_app", user: { customer: { id: customerId } } };
  const [rows, total] = await prisma.$transaction([
    prisma.notification.findMany({ where, select: { id: true, message: true, readAt: true, createdAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit }),
    prisma.notification.count({ where }),
  ], { isolationLevel: "RepeatableRead" });
  return { items: rows.map(({ readAt, ...row }) => ({ ...row, read: readAt !== null })), total, page, limit };
}

export async function markCustomerNoticeRead(prisma: PrismaClient, customerId: string, id: string) {
  const where = { id, channel: "in_app", user: { customer: { id: customerId } } };
  return prisma.$transaction(async (tx) => {
    await tx.notification.updateMany({ where: { ...where, readAt: null }, data: { readAt: new Date() } });
    return tx.notification.findFirst({ where, select: { id: true } });
  });
}
