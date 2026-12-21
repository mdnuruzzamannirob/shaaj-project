import { z } from "zod";
const id = z.uuid().transform((value) => value.toLowerCase());
export const createShipmentInput = z.strictObject({
  orderId: id, warehouseId: id, carrier: z.literal("Manual"), tracking: z.string().trim().min(1).max(120),
  lines: z.array(z.strictObject({ orderLineId: id, quantity: z.int().min(1).max(2_147_483_647) })).min(1).max(100)
    .refine((lines) => new Set(lines.map((line) => line.orderLineId)).size === lines.length)
    .transform((lines) => lines.sort((a, b) => a.orderLineId.localeCompare(b.orderLineId))),
});
export const shipmentId = id;
