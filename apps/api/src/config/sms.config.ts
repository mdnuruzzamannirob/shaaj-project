import { z } from "zod";
import { createTwilioProvider } from "../integrations/sms/twilio/twilio.provider.ts";

const twilioSettings = z.object({
  TWILIO_ACCOUNT_SID: z.string().regex(/^AC[a-f0-9]{32}$/i),
  TWILIO_AUTH_TOKEN: z.string().trim().min(1),
  TWILIO_FROM: z.string().regex(/^\+[1-9]\d{7,14}$/),
});

export function loadSmsProvider(env: NodeJS.ProcessEnv) {
  if (!env.TWILIO_SMS_ENABLED || env.TWILIO_SMS_ENABLED === "false") return undefined;
  const settings = twilioSettings.safeParse(env);
  if (env.TWILIO_SMS_ENABLED !== "true" || !settings.success) throw new Error("Configure valid Twilio SMS credentials and sender");
  return createTwilioProvider({ accountSid: settings.data.TWILIO_ACCOUNT_SID, authToken: settings.data.TWILIO_AUTH_TOKEN, from: settings.data.TWILIO_FROM });
}
