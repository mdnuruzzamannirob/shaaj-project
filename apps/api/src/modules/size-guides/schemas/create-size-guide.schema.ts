import { z } from "zod";

const measurement = z.object({ size: z.string().trim().min(1).max(32) })
  .catchall(z.number().positive())
  .refine((row) => {
    const names = Object.keys(row).filter((key) => key !== "size");
    return names.length > 0
      && names.length <= 30
      && names.every((name) => /^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(name) && name.toLowerCase() !== "unit");
  });

export const sizeGuideInput = z.strictObject({
  name: z.string().trim().min(1).max(120),
  unit: z.enum(["cm", "in"]),
  rows: z.array(measurement).min(1).max(60)
    .refine((rows) => new Set(rows.map(({ size }) => size.toUpperCase())).size === rows.length),
});
