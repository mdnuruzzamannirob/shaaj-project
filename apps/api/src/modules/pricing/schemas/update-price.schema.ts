import { z } from "zod";

export const paisa = z.int().nonnegative();
const date = z.iso.datetime({ offset: true }).transform((value) => new Date(value));

export const priceInput = z.strictObject({
  variantId: z.uuid(),
  regular: paisa,
  sale: paisa.nullable().default(null),
  startsAt: date.nullable().default(null),
  endsAt: date.nullable().default(null),
}).refine(({ regular, sale, startsAt, endsAt }) =>
  sale === null ? !startsAt && !endsAt : sale < regular && !!startsAt && !!endsAt && endsAt > startsAt,
);
