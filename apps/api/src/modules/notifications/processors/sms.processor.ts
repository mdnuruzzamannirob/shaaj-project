import type { PrismaClient } from "../../../generated/prisma/client.ts";
import type { SmsProvider } from "../../../integrations/sms/interfaces/sms-provider.interface.ts";
import { claimQueuedSms, finishSmsNotification, flagStaleSmsNotifications, readSmsRecipient } from "../notifications.repository.ts";
import { notificationPreferences } from "../services/notification-preference.service.ts";

export async function processSmsNotifications(prisma: PrismaClient, provider: SmsProvider, limit = 10) {
  await flagStaleSmsNotifications(prisma, new Date(Date.now() - 120_000));
  let count = 0;
  while (count < limit) {
    const notice = await claimQueuedSms(prisma);
    if (!notice) break;
    count++;
    const recipient = notice.userId ? await readSmsRecipient(prisma, notice.userId) : null;
    if (!recipient || !notificationPreferences(recipient.preferences).smsEnabled) {
      await finishSmsNotification(prisma, notice.id, { status: "suppressed" });
      continue;
    }
    const outcome = await provider.submit(recipient.phone, notice.message).catch(() => ({ outcome: "review" } as const));
    await finishSmsNotification(prisma, notice.id, outcome.outcome === "submitted"
      ? { status: "submitted", providerReference: outcome.reference, providerStatus: outcome.providerStatus }
      : { status: outcome.outcome });
  }
  return count;
}
