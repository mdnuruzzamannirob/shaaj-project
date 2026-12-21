import { z } from "zod";
import type { SmsProvider } from "../interfaces/sms-provider.interface.ts";
import { createTwilioClient } from "./twilio.client.ts";

const message = z.object({
  sid: z.string().regex(/^SM[a-f0-9]{32}$/i),
  status: z.enum(["accepted", "queued", "sending", "sent", "delivered", "undelivered", "failed"]),
});

export function createTwilioProvider(settings: { accountSid: string; authToken: string; from: string },
  send: typeof fetch = fetch): SmsProvider {
  const request = createTwilioClient(settings, send);
  return {
    async submit(to, body) {
      if (!/^\+[1-9]\d{7,14}$/.test(to) || !body.trim() || body.length > 480) return { outcome: "failed" };
      try {
        const response = await request(to, body);
        if (response.status === 429) return { outcome: "retry" };
        if (!response.ok) return { outcome: response.status >= 400 && response.status < 500 ? "failed" : "review" };
        const parsed = message.safeParse(await response.json());
        if (!parsed.success) return { outcome: "review" };
        if (["failed", "undelivered"].includes(parsed.data.status)) return { outcome: "failed" };
        return { outcome: "submitted", reference: parsed.data.sid, providerStatus: parsed.data.status };
      } catch {
        return { outcome: "review" };
      }
    },
  };
}
