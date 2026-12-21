import { z } from "zod";
import { ledgerPaisa } from "../../supplier-payables/schemas/record-supplier-invoice.schema.ts";

export const codStatementCarrier = z.enum(["Manual", "Pathao", "Steadfast", "REDX"]);
export const codStatementDate = z.iso.date().refine((date) => !date.startsWith("0000"));

const amounts = { gross: ledgerPaisa, fee: ledgerPaisa, net: ledgerPaisa };
const line = z.strictObject({ tracking: z.string().trim().min(1).max(120), ...amounts });

export const recordCodSettlementInput = z.strictObject({
  carrier: codStatementCarrier,
  reference: z.string().trim().min(1).max(120),
  statementDate: codStatementDate,
  ...amounts,
  lines: z.array(line).min(1).max(500)
    .refine((lines) => new Set(lines.map(({ tracking }) => tracking)).size === lines.length)
    .transform((lines) => lines.sort((a, b) => a.tracking < b.tracking ? -1 : Number(a.tracking > b.tracking))),
});

export type CodStatementInput = z.infer<typeof recordCodSettlementInput>;
