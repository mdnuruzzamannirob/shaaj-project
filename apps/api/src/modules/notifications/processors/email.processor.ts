import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { claimQueuedNotification, finishNotification, flagStaleNotifications, readNotificationRecipient } from "../notifications.repository.ts";
import { notificationPreferences } from "../services/notification-preference.service.ts";

export async function processEmailNotifications(prisma: PrismaClient, send: (to: string, message: string) => Promise<void>, limit = 3) {
  await flagStaleNotifications(prisma, "email", new Date(Date.now() - 120_000));
  let count = 0;
  while (count < limit) {
    const notice = await claimQueuedNotification(prisma, "email");
    if (!notice) break;
    count++;
    const recipient = notice.userId ? await readNotificationRecipient(prisma, notice.userId) : null;
    if (!recipient || !notificationPreferences(recipient.preferences).emailEnabled) {
      await finishNotification(prisma, notice.id, "email", { status: "suppressed" });
      continue;
    }
    let status = "submitted";
    try {
      await send(recipient.user.email, notice.message);
    } catch {
      status = "review";
    }
    await finishNotification(prisma, notice.id, "email", { status });
  }
  return count;
}
