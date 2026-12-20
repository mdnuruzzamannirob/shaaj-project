import type { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { sizeGuideInput } from "./schemas/create-size-guide.schema.ts";

export function writeSizeGuide(transaction: Prisma.TransactionClient, data: z.infer<typeof sizeGuideInput>, id?: string) {
  return id
    ? transaction.sizeGuide.update({ where: { id }, data, select: { id: true } })
    : transaction.sizeGuide.create({ data, select: { id: true } });
}
