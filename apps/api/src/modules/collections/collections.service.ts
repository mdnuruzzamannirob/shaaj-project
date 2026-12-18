import type { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.ts";
import { CatalogWriteError } from "../products/catalog-write-error.ts";
import type { collectionInput } from "./schemas/create-collection.schema.ts";

export function publishedBy(now: Date): Prisma.ProductWhereInput {
  return { status: "published", publishedAt: { lte: now } };
}

export async function writeCollection(
  transaction: Prisma.TransactionClient,
  input: z.infer<typeof collectionInput>,
  id?: string,
) {
  const { items, ...data } = input;
  const count = await transaction.product.count({
    where: { ...publishedBy(new Date()), id: { in: items.map(({ productId }) => productId) } },
  });
  if (count !== items.length) throw new CatalogWriteError(400);

  const options = { data, select: { id: true } } as const;
  const result = id
    ? await transaction.collection.update({ where: { id }, ...options })
    : await transaction.collection.create(options);
  if (id) await transaction.collectionItem.deleteMany({ where: { collectionId: id } });
  await transaction.collectionItem.createMany({
    data: items.map((item) => ({ ...item, collectionId: result.id })),
  });
  return result;
}
