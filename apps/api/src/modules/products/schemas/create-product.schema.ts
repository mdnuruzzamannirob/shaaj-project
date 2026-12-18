import { z } from "zod";
import { catalogNames, catalogSlug } from "../../categories/schemas/create-category.schema.ts";

const shortText = z.string().trim().max(1000);
const categoryIds = z.array(z.uuid()).max(100)
  .refine((ids) => new Set(ids).size === ids.length)
  .transform((ids) => ids.sort());

export const draftInput = z.strictObject({
  slug: catalogSlug,
  names: catalogNames,
  descriptions: z.strictObject({ en: z.string().trim().max(8000).optional(), bn: z.string().trim().max(8000).optional() }).default({}),
  details: z.strictObject({ fit: shortText.optional(), fabric: shortText.optional(), care: shortText.optional() }).default({}),
  categoryIds: categoryIds.default([]),
  mediaIds: z.array(z.uuid()).max(30).refine((ids) => new Set(ids).size === ids.length).optional(),
  sizeGuideId: z.uuid().nullable().optional(),
  featured: z.boolean().default(false),
  status: z.literal("draft").default("draft"),
});
