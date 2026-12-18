import type { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.ts";
import { CatalogWriteError } from "../products/catalog-write-error.ts";
import { publicProduct } from "../products/services/publication.service.ts";
import type { lookbookInput } from "./schemas/lookbook.schema.ts";

export async function writeLookbook(transaction: Prisma.TransactionClient, input: z.infer<typeof lookbookInput>, id?: string) {
  const { slug, names: titles, status, lookItems } = input;
  const productIds = [...new Set(lookItems.map(({ productId }) => productId))];
  const mediaIds = [...new Set(lookItems.map(({ mediaId }) => mediaId))];
  const now = new Date();
  const products = await transaction.product.count({
    where: { id: { in: productIds }, ...(status === "published" ? publicProduct(now) : {}) },
  });
  const media = await transaction.media.count({ where: { id: { in: mediaIds } } });
  if (products !== productIds.length || media !== mediaIds.length) throw new CatalogWriteError(400);

  const previous = id ? await transaction.lookbook.findUnique({ where: { id }, select: { publishedAt: true } }) : null;
  if (id && !previous) throw new CatalogWriteError(404);
  const data = { slug, titles, publishedAt: status === "published" ? previous?.publishedAt ?? now : null };
  const result = id
    ? await transaction.lookbook.update({ where: { id }, data, select: { id: true } })
    : await transaction.lookbook.create({ data, select: { id: true } });
  if (id) await transaction.look.deleteMany({ where: { lookbookId: id } });
  await transaction.look.createMany({ data: lookItems.map((item) => ({ ...item, lookbookId: result.id })) });
  return result;
}
