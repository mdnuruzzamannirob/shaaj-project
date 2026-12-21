import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { claimQueuedNotification, finishNotification, flagStaleNotifications, readNotificationRecipient } from "../notifications.repository.ts";
import { retryNotification } from "../services/notifications.service.ts";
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
    let result: { status: string; nextAttemptAt?: Date } = { status: "submitted" };
    try {
      await send(recipient.user.email, notice.message);
    } catch (error) {
      const code = error && typeof error === "object" && "responseCode" in error ? error.responseCode : null;
      result = typeof code === "number" && code >= 400 && code < 500
        ? retryNotification(notice.attempts)
        : { status: typeof code === "number" && code >= 500 ? "failed" : "review" };
    }
    await finishNotification(prisma, notice.id, "email", result);
  }
  return count;
}
