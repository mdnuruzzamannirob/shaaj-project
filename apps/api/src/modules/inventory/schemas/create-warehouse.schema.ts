import { z } from "zod";

export const createWarehouseInput = z.strictObject({
  name: z.string().trim().min(1).max(160),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9-]{0,39}$/),
  active: z.boolean(),
});

export const updateWarehouseInput = createWarehouseInput.partial().refine((data) => Object.keys(data).length > 0);
