import { z } from "zod";
import { ledgerPaisa } from "./record-supplier-invoice.schema.ts";

const id = z.uuid().transform((value) => value.toLowerCase());
const positivePaisa = ledgerPaisa.refine((value) => value !== "0");
const allocation = z.strictObject({ receiptEntryId: id, amount: positivePaisa });

export const recordSupplierPaymentInput = z.strictObject({
  supplierId: id,
  reference: z.string().trim().min(1).max(120),
  evidenceReference: z.string().trim().min(1).max(250),
  amount: positivePaisa,
  occurredAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value).toISOString()),
  allocations: z.array(allocation).min(1).max(100)
    .refine((items) => new Set(items.map((item) => item.receiptEntryId)).size === items.length)
    .transform((items) => items.sort((a, b) => a.receiptEntryId.localeCompare(b.receiptEntryId))),
});
