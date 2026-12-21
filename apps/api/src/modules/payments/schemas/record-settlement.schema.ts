import { z } from "zod";
import { ledgerPaisa } from "../../supplier-payables/schemas/record-supplier-invoice.schema.ts";

export const recordSettlementInput = z.strictObject({
  reference: z.string().trim().min(1).max(120),
  gross: ledgerPaisa.refine((value) => value !== "0"),
  fee: ledgerPaisa,
  net: ledgerPaisa,
  settledAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value).toISOString()),
}).refine((input) => BigInt(input.gross) === BigInt(input.fee) + BigInt(input.net));
