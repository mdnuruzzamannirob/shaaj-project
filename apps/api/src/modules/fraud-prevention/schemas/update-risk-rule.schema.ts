import { z } from "zod";
import { ledgerPaisa } from "../../supplier-payables/schemas/record-supplier-invoice.schema.ts";

export const riskConditions = z.strictObject({
  maxFailedDeliveries: z.int().min(1).max(100).optional(),
  windowDays: z.int().min(1).max(365).optional(),
  maxTotalPaisa: ledgerPaisa.refine((value) => value !== "0").optional(),
  maxUnits: z.int().min(1).max(1000).optional(),
  paymentMethod: z.enum(["cod", "bkash", "sslcommerz"]).optional(),
}).refine((value) => value.maxFailedDeliveries !== undefined || value.maxTotalPaisa !== undefined || value.maxUnits !== undefined)
  .refine((value) => value.windowDays === undefined || value.maxFailedDeliveries !== undefined);

export const createRiskRuleInput = z.strictObject({
  name: z.string().trim().min(1).max(120), conditions: riskConditions, active: z.boolean().default(false),
});
export const updateRiskRuleInput = z.strictObject({ active: z.boolean() });
export const riskRuleId = z.uuid().transform((value) => value.toLowerCase());
