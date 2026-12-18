import { z } from "zod";

export const catalogSlug = z.string().trim().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const catalogNames = z.strictObject({
  en: z.string().trim().min(1).max(120),
  bn: z.string().trim().min(1).max(120),
});

export const categoryInput = z.strictObject({
  slug: catalogSlug,
  names: catalogNames,
  parentId: z.uuid().nullable().default(null),
  featured: z.boolean().default(false),
});
