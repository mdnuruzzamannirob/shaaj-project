import type { z } from "zod";
import type { Prisma } from "../../../generated/prisma/client.ts";
import { insertSmsNotification, readSmsRecipient } from "../notifications.repository.ts";
import { smsNotice } from "../schemas/send-notification.schema.ts";
import { notificationPreferences } from "./notification-preference.service.ts";

export async function queueSmsNotification(tx: Prisma.TransactionClient, input: z.infer<typeof smsNotice>) {
  const { userId, eventKey, message } = smsNotice.parse(input);
  const recipient = await readSmsRecipient(tx, userId);
  if (!recipient || !notificationPreferences(recipient.preferences).smsEnabled) return false;
  return (await insertSmsNotification(tx, userId, `sms:${userId}:${eventKey}`, message)).count === 1;
}
