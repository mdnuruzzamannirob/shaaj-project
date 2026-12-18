import { z } from "zod";

const instant = z.iso.datetime({ offset: true }).transform((value) => new Date(value));

export const couponCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/).max(60);
export const couponRules = z.strictObject({
  percent: z.int().min(1).max(100),
  minimumSubtotal: z.int().nonnegative().optional(),
});

export const couponInput = z.strictObject({
  code: couponCode,
  rules: couponRules,
  maxUses: z.int().positive().max(2_147_483_647),
  startsAt: instant,
  endsAt: instant,
}).refine(({ startsAt, endsAt }) => startsAt < endsAt);
