import type { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.ts";
import { CatalogWriteError } from "../catalog/catalog-write-error.ts";
import { attributeChoices, type attributeInput } from "./schemas/create-attribute.schema.ts";

export async function writeAttribute(
  transaction: Prisma.TransactionClient,
  input: z.infer<typeof attributeInput>,
  id?: string,
) {
  if (!id) return transaction.attribute.create({ data: input, select: { id: true } });

  const existing = await transaction.attribute.findUnique({ where: { id } });
  if (!existing) throw new CatalogWriteError(404);
  if (existing.name !== input.name) throw new CatalogWriteError(409);

  const next = new Set(input.choices);
  const prior = attributeChoices.parse(existing.choices);
  const removed = prior.filter((choice) => !next.has(choice));
  if (removed.length) {
    const used = await transaction.variant.findFirst({
      where: { active: true, OR: removed.map((choice) => ({ options: { path: [input.name], equals: choice } })) },
      select: { id: true },
    });
    if (used) throw new CatalogWriteError(409);
  }
  return transaction.attribute.update({ where: { id }, data: { choices: input.choices }, select: { id: true } });
}
