import type { PrismaClient } from "../../../generated/prisma/client.ts";
import type { SmsProvider } from "../../../integrations/sms/interfaces/sms-provider.interface.ts";
import { claimQueuedNotification, finishNotification, flagStaleNotifications, readNotificationRecipient } from "../notifications.repository.ts";
import { retryNotification } from "../services/notifications.service.ts";
import { notificationPreferences } from "../services/notification-preference.service.ts";

export async function processSmsNotifications(prisma: PrismaClient, provider: SmsProvider, limit = 10) {
  await flagStaleNotifications(prisma, "sms", new Date(Date.now() - 120_000));
  let count = 0;
  while (count < limit) {
    const notice = await claimQueuedNotification(prisma, "sms");
    if (!notice) break;
    count++;
    const recipient = notice.userId ? await readNotificationRecipient(prisma, notice.userId) : null;
    if (!recipient || !notificationPreferences(recipient.preferences).smsEnabled) {
      await finishNotification(prisma, notice.id, "sms", { status: "suppressed" });
      continue;
    }
    const outcome = await provider.submit(recipient.phone, notice.message).catch(() => ({ outcome: "review" } as const));
    await finishNotification(prisma, notice.id, "sms", outcome.outcome === "submitted"
      ? { status: "submitted", providerReference: outcome.reference, providerStatus: outcome.providerStatus }
      : outcome.outcome === "retry" ? retryNotification(notice.attempts) : { status: outcome.outcome });
  }
  return count;
}
