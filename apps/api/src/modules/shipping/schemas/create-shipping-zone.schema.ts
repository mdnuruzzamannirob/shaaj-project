import { z } from "zod";

export const shippingId = z.uuid().transform((value) => value.toLowerCase());

const text = z.string().trim().min(1).max(120);

export const shippingIdempotencyKey = z.string().trim().min(1).max(100);

const locationIds = z.array(shippingId).max(2000).refine((values) => new Set(values).size === values.length);

export const zoneSchema = z.strictObject({ name: text, active: z.boolean(), locationIds });

export const methodSchema = z.strictObject({ zoneId: shippingId, carrier: text, name: text, fee: z.int().min(0).max(Number.MAX_SAFE_INTEGER), active: z.boolean() });

export const zoneUpdate = zoneSchema.partial().refine((value) => Object.keys(value).length > 0);

export const methodUpdate = methodSchema.partial().refine((value) => Object.keys(value).length > 0);
