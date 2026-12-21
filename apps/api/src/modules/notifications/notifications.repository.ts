import type { Prisma } from "../../generated/prisma/client.ts";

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

export function readSmsRecipient(database: Prisma.TransactionClient, userId: string) {
  return database.customer.findFirst({
    where: { userId, user: { status: "ACTIVE", verifiedAt: { not: null } } },
    select: { phone: true, preferences: true },
  });
}

export function insertSmsNotification(database: Prisma.TransactionClient, userId: string, eventKey: string, message: string) {
  return database.notification.createMany({ data: { channel: "sms", status: "queued", userId, eventKey, message }, skipDuplicates: true });
}

export async function claimQueuedSms(database: Prisma.TransactionClient) {
  const [notice] = await database.$queryRaw<{ id: string; userId: string | null; message: string }[]>`
    WITH next AS (
      SELECT id FROM notifications WHERE channel = 'sms' AND status = 'queued'
      ORDER BY created_at, id FOR UPDATE SKIP LOCKED LIMIT 1
    )
    UPDATE notifications n SET status = 'sending', updated_at = CURRENT_TIMESTAMP FROM next
    WHERE n.id = next.id RETURNING n.id, n.user_id AS "userId", n.message
  `;
  return notice;
}

export function finishSmsNotification(database: Prisma.TransactionClient, id: string,
  data: { status: string; providerReference?: string; providerStatus?: string }) {
  return database.notification.updateMany({ where: { id, channel: "sms", status: "sending" }, data });
}

export function flagStaleSmsNotifications(database: Prisma.TransactionClient, cutoff: Date) {
  return database.notification.updateMany({
    where: { channel: "sms", status: "sending", updatedAt: { lte: cutoff } }, data: { status: "review" },
  });
}
