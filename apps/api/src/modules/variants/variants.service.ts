import type { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.ts";
import { attributeChoices, choiceKey } from "../attributes/schemas/create-attribute.schema.ts";
import { CatalogWriteError } from "../catalog/catalog-write-error.ts";
import { requirePricedVariant } from "../products/services/publication.service.ts";
import type { variantInput } from "./schemas/create-variant.schema.ts";
import { generateSku } from "./sku.service.ts";

export async function writeVariant(
  transaction: Prisma.TransactionClient,
  input: z.infer<typeof variantInput>,
  id?: string,
) {
  const existing = id ? await transaction.variant.findUnique({
    where: { id }, select: { productId: true, sku: true },
  }) : null;
  if (id && !existing) throw new CatalogWriteError(404);
  if (existing && existing.productId !== input.productId) throw new CatalogWriteError(409);

  const product = await transaction.product.findUnique({
    where: { id: input.productId },
    select: { id: true, slug: true, status: true },
  });
  if (!product || product.status === "archived") throw new CatalogWriteError(400);

  const attributes = await transaction.attribute.findMany({
    where: { name: { in: ["size", "color"] } }, select: { name: true, choices: true },
  });

  function canonical(name: "size" | "color"): string {
    const choices = attributeChoices.safeParse(attributes.find((attribute) => attribute.name === name)?.choices);
    const match = choices.data?.find((choice) => choiceKey(choice) === choiceKey(input.options[name]));
    if (!match) throw new CatalogWriteError(400);
    return match;
  }

  const options = { size: canonical("size"), color: canonical("color") };
  const sku = input.sku ?? existing?.sku ?? generateSku(product, options);
  const data = { productId: product.id, sku, options, active: input.active };

  const result = id
    ? await transaction.variant.update({ where: { id }, data, select: { id: true } })
    : await transaction.variant.create({ data, select: { id: true } });
  if (product.status === "published" && !input.active) await requirePricedVariant(transaction, product.id);
  return result;
}
