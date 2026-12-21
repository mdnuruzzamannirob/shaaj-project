import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { jsonPaisa } from "../../supplier-payables/services/supplier-payables.service.ts";
import { readTopSellers } from "../analytics.repository.ts";

export async function productReport(prisma: PrismaClient, from: string, to: string) {
  const sellers = await readTopSellers(prisma, from, to);
  return { items: sellers.map(({ units, ...product }) => ({ ...product, units: jsonPaisa(units) })) };
}
