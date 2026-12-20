import { z } from "zod";
import { readStockHoldSeconds } from "../modules/inventory/services/stock-reservation.service.ts";
import { createBkashProvider } from "../integrations/payment/bkash/bkash.provider.ts";
import { createSslcommerzProvider } from "../integrations/payment/sslcommerz/sslcommerz.provider.ts";

const required = z.string().trim().min(1);
const httpsCallback = z.url().max(255).refine((value) => {
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password && !url.hash;
});
const sandboxSettings = z.object({
  BKASH_USERNAME: required,
  BKASH_PASSWORD: required,
  BKASH_APP_KEY: required,
  BKASH_APP_SECRET: required,
  BKASH_CALLBACK_URL: httpsCallback,
});

const sslcommerzSettings = z.object({
  SSLCOMMERZ_STORE_ID: required.max(30),
  SSLCOMMERZ_STORE_PASSWORD: required.max(30),
  SSLCOMMERZ_SUCCESS_URL: httpsCallback,
  SSLCOMMERZ_FAIL_URL: httpsCallback,
  SSLCOMMERZ_CANCEL_URL: httpsCallback,
  SSLCOMMERZ_IPN_URL: httpsCallback,
});

export function loadSslcommerzSandbox(env: NodeJS.ProcessEnv) {
  if (env.PAYMENT_MODE !== "sandbox" || env.SSLCOMMERZ_ENABLED !== "true") return undefined;
  const usable = sslcommerzSettings.safeParse(env);
  if (!usable.success) throw new Error("Configure SSLCommerz sandbox credentials and HTTPS redirect and IPN URLs");
  const settings = usable.data;
  return {
    holdSeconds: readStockHoldSeconds(env.STOCK_HOLD_SECONDS),
    provider: createSslcommerzProvider({
      storeId: settings.SSLCOMMERZ_STORE_ID, password: settings.SSLCOMMERZ_STORE_PASSWORD,
      successUrl: settings.SSLCOMMERZ_SUCCESS_URL, failUrl: settings.SSLCOMMERZ_FAIL_URL,
      cancelUrl: settings.SSLCOMMERZ_CANCEL_URL, ipnUrl: settings.SSLCOMMERZ_IPN_URL,
    }),
  };
}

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
