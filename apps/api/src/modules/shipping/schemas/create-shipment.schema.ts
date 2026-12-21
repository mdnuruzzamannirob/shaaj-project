import { z } from "zod";
const id = z.uuid().transform((value) => value.toLowerCase());
const shipmentPlan = z.strictObject({
  orderId: id,
  warehouseId: id,
  lines: z
    .array(
      z.strictObject({
        orderLineId: id,
        quantity: z.int().min(1).max(2_147_483_647),
      }),
    )
    .min(1)
    .max(100)
    .refine(
      (lines) =>
        new Set(lines.map((line) => line.orderLineId)).size === lines.length,
    )
    .transform((lines) =>
      lines.sort((a, b) => a.orderLineId.localeCompare(b.orderLineId)),
    ),
});
export const createShipmentInput = z.discriminatedUnion("carrier", [
  z.strictObject({
    orderId: id,
    warehouseId: id,
    carrier: z.literal("Manual"),
    tracking: z.string().trim().min(1).max(120),
    lines: shipmentPlan.shape.lines,
  }),
  shipmentPlan.extend({ carrier: z.literal("Steadfast") }),
  shipmentPlan.extend({
    carrier: z.literal("REDX"),
    deliveryAreaId: z.int().positive(),
    deliveryArea: z.string().trim().min(1).max(150),
    weightGrams: z.int().min(1).max(10_000),
    declaredValueTaka: z.int().positive().max(2_147_483_647),
  }),
  shipmentPlan.extend({
    carrier: z.literal("Pathao"),
    recipientCityId: z.int().positive(),
    recipientZoneId: z.int().positive(),
    recipientAreaId: z.int().positive().optional(),
    itemWeight: z.number().min(0.5).max(10).default(0.5),
  }),
]);
export const shipmentId = id;
