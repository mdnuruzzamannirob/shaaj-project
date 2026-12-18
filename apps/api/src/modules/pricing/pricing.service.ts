import type { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.ts";
import { CatalogWriteError } from "../products/catalog-write-error.ts";
import type { priceBatchInput } from "./schemas/bulk-update-prices.schema.ts";
import type { priceInput } from "./schemas/update-price.schema.ts";

export async function writePrice(transaction: Prisma.TransactionClient, input: z.infer<typeof priceInput>, id?: string) {
  if (id) {
    const previous = await transaction.price.findUnique({ where: { id }, select: { variantId: true } });
    if (!previous) throw new CatalogWriteError(404);
    if (previous.variantId !== input.variantId) throw new CatalogWriteError(409);
  } else {
    const variant = await transaction.variant.findUnique({ where: { id: input.variantId }, select: { id: true } });
    if (!variant) throw new CatalogWriteError(400);
  }

  const { variantId, regular, sale, ...window } = input;
  const data = { ...window, regular: BigInt(regular), sale: sale === null ? null : BigInt(sale) };
  return id
    ? transaction.price.update({ where: { id }, data, select: { id: true } })
    : transaction.price.create({ data: { ...data, variantId }, select: { id: true } });
}

export async function updatePriceBatch(transaction: Prisma.TransactionClient, input: z.infer<typeof priceBatchInput>) {
  const regular = BigInt(input.regular);
  const where = { id: { in: input.ids } };
  const records = await transaction.price.findMany({ where, select: { id: true, sale: true } });
  if (records.length !== input.ids.length || records.some(({ sale }) => sale !== null && sale >= regular)) {
    throw new CatalogWriteError(400);
  }
  return transaction.price.updateManyAndReturn({
    where: { ...where, regular: { not: regular } }, data: { regular }, select: { id: true },
  });
}
