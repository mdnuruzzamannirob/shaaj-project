import { z } from "zod";

export const cartInactivitySeconds = z.int().min(60).max(30 * 24 * 60 * 60);
export function loadCartInactivityPolicy(env: NodeJS.ProcessEnv) {
  const value = env.CART_INACTIVITY_SECONDS;
  if (value === undefined || value === "") return undefined;
  const parsed = z.string().regex(/^\d+$/).transform(Number).pipe(cartInactivitySeconds).safeParse(value);
  if (!parsed.success) throw new Error("Set CART_INACTIVITY_SECONDS between 60 and 2592000");
  return { inactivitySeconds: parsed.data };
}
