import type { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.ts";
import { CatalogWriteError } from "../products/catalog-write-error.ts";
import type { bannerInput } from "./schemas/banner.schema.ts";

export async function writeBanner(transaction: Prisma.TransactionClient, data: z.infer<typeof bannerInput>, id?: string) {
  const media = await transaction.media.findUnique({ where: { id: data.mediaId }, select: { id: true } });
  if (!media) throw new CatalogWriteError(400);
  return id
    ? transaction.banner.update({ where: { id }, data, select: { id: true } })
    : transaction.banner.create({ data, select: { id: true } });
}
