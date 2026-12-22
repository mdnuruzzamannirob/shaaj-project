import { z } from "zod";

export const cartInactivitySeconds = z.int().min(60).max(30 * 24 * 60 * 60);
export function loadCartInactivityPolicy(env: NodeJS.ProcessEnv) {
  const value = env.CART_INACTIVITY_SECONDS;
  if (value === undefined || value === "") return undefined;
  const parsed = z.string().regex(/^\d+$/).transform(Number).pipe(cartInactivitySeconds).safeParse(value);
  if (!parsed.success) throw new Error("Set CART_INACTIVITY_SECONDS between 60 and 2592000");
  return { inactivitySeconds: parsed.data };
}

// Product policy for low-frequency, opt-in email reminders.
export const reminderInactivityMs = 24 * 60 * 60 * 1000;
export const reminderCooldownMs = 7 * reminderInactivityMs;
export const reminderLifetimeMs = reminderInactivityMs;

export function loadCartReminderOrigin(env: NodeJS.ProcessEnv): URL | undefined {
  if (env.CART_RECOVERY_EMAIL_ENABLED !== "true") return;
  const origin = env.WEB_ORIGIN && URL.parse(env.WEB_ORIGIN);
  if (!origin || origin.origin !== env.WEB_ORIGIN || origin.protocol !== "https:") {
    throw new Error("Configure an HTTPS WEB_ORIGIN to enable cart recovery email");
  }
  return origin;
}
