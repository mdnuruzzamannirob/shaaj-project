import { z } from "zod";

export const updateNotificationPreferences = z.strictObject({
  emailEnabled: z.boolean().optional(),
  smsEnabled: z.boolean().optional(),
  inAppEnabled: z.boolean().optional(),
}).refine((value) => Object.values(value).some((channel) => channel !== undefined));

export const storedNotificationPreferences = z.object({
  emailEnabled: z.boolean().catch(true).default(true),
  smsEnabled: z.boolean().catch(false).default(false),
  inAppEnabled: z.boolean().catch(true).default(true),
});
