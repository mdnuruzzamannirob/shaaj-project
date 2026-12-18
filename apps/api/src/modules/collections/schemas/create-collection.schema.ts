import { z } from "zod";
import { catalogNames, catalogSlug } from "../../categories/schemas/create-category.schema.ts";

const instant = z.iso.datetime({ offset: true }).transform((value) => new Date(value));

const items = z.array(z.strictObject({
  productId: z.uuid(),
  position: z.int().positive().max(10_000),
})).min(1).max(200).refine((rows) =>
  new Set(rows.map(({ productId }) => productId)).size === rows.length
  && new Set(rows.map(({ position }) => position)).size === rows.length,
).transform((rows) => rows.sort((first, second) => first.position - second.position));

export const collectionInput = z.strictObject({
  slug: catalogSlug,
  names: catalogNames,
  items,
  startsAt: instant,
  endsAt: instant.nullable().default(null),
  featured: z.boolean().default(false),
}).refine(({ startsAt, endsAt }) => !endsAt || endsAt > startsAt);
