import type { Prisma } from "../../../generated/prisma/client.ts";
import { insertNotification } from "../notifications.repository.ts";
import { notificationPreferences } from "../services/notification-preference.service.ts";

export async function queueTicketReplyNotice(tx: Prisma.TransactionClient, customer: {
  userId: string; preferences: Prisma.JsonValue; user: { status: string };
}, messageId: string) {
  if (customer.user.status === "ACTIVE" && notificationPreferences(customer.preferences).inAppEnabled) {
    await insertNotification(tx, customer.userId, `support.reply:${messageId}`, "SHAAJ support replied to your ticket.", "in_app");
  }
}
