import type { Prisma } from "../../../generated/prisma/client.ts";
import { CatalogWriteError } from "../catalog-write-error.ts";

export async function requirePricedVariant(transaction: Prisma.TransactionClient, productId: string): Promise<void> {
  const variant = await transaction.variant.findFirst({
    where: { productId, active: true, price: { isNot: null } },
    select: { id: true },
  });
  if (!variant) throw new CatalogWriteError(409);
}

export async function requirePublicationReady(transaction: Prisma.TransactionClient, productId: string): Promise<void> {
  const image = await transaction.productMedia.findFirst({
    where: { productId }, select: { id: true },
  });
  if (!image) throw new CatalogWriteError(409);
  await requirePricedVariant(transaction, productId);
}
