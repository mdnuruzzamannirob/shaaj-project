import { createSupplierInput } from "./create-supplier.schema.ts";

export const updateSupplierInput = createSupplierInput.partial()
  .refine((input) => Object.keys(input).length > 0);
