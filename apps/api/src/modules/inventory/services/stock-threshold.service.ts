import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { writeProcurement } from "../../procurement/procurement-write.ts";
import { updateStockThreshold } from "../repositories/inventory.repository.ts";

export function saveStockThreshold(
  prisma: PrismaClient, actor: Parameters<typeof writeProcurement>[1], key: string, id: string, data: { threshold: number },
) {
  return writeProcurement(prisma, actor, key, {
    collection: "inventory", action: "inventory.update", operation: "update", id, data,
  }, (tx) => updateStockThreshold(tx, id, data.threshold));
}
