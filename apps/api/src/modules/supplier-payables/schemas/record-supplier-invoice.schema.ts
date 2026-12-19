import { z } from "zod";

const id = z.uuid().transform((value) => value.toLowerCase());
export const ledgerPaisa = z.union([
  z.int().nonnegative().transform(String),
  z.string().regex(/^(0|[1-9]\d{0,18})$/),
]).refine((value) => value.length < 19 || value <= "9223372036854775807");

export const recordSupplierInvoiceInput = z.strictObject({
  supplierId: id,
  reference: z.string().trim().min(1).max(120),
  receiptIds: z.array(id).min(1).max(100)
    .refine((items) => new Set(items).size === items.length)
    .transform((items) => items.sort()),
  total: ledgerPaisa,
  invoicedAt: z.iso.date(),
});
