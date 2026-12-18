import { z } from "zod";
import { catalogNames, catalogSlug } from "../../categories/schemas/create-category.schema.ts";

export const lookbookInput = z.strictObject({
  slug: catalogSlug,
  names: catalogNames,
  lookItems: z.array(z.strictObject({
    mediaId: z.uuid(),
    productId: z.uuid(),
    position: z.int().positive().max(10_000),
  })).max(100).refine((items) =>
    new Set(items.map(({ position }) => position)).size === items.length,
  ).transform((items) => items.sort((a, b) => a.position - b.position)),
  status: z.enum(["pending", "published"]).default("pending"),
}).refine(({ status, lookItems }) => status === "pending" || lookItems.length > 0);
