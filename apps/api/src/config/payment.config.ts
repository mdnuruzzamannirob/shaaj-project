import { z } from "zod";
import { readStockHoldSeconds } from "../modules/inventory/services/stock-reservation.service.ts";
import { createBkashProvider } from "../integrations/payment/bkash/bkash.provider.ts";

const required = z.string().trim().min(1);
const sandboxSettings = z.object({
  BKASH_USERNAME: required,
  BKASH_PASSWORD: required,
  BKASH_APP_KEY: required,
  BKASH_APP_SECRET: required,
  BKASH_CALLBACK_URL: z.url().refine((value) => {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.hash;
  }),
});

export function loadBkashSandbox(env: NodeJS.ProcessEnv) {
  if (env.PAYMENT_MODE !== "sandbox" || env.BKASH_ENABLED !== "true") return undefined;
  const result = sandboxSettings.safeParse(env);
  if (!result.success) throw new Error("Configure the bKash sandbox credentials and HTTPS callback URL");
  const settings = result.data;
  return {
    holdSeconds: readStockHoldSeconds(env.STOCK_HOLD_SECONDS),
    provider: createBkashProvider({
      username: settings.BKASH_USERNAME, password: settings.BKASH_PASSWORD,
      appKey: settings.BKASH_APP_KEY, appSecret: settings.BKASH_APP_SECRET, callbackUrl: settings.BKASH_CALLBACK_URL,
    }),
  };
}
