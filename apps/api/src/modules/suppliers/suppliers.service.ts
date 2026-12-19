import type { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { writeProcurement } from "../procurement/procurement-write.ts";
import type { createSupplierInput } from "./schemas/create-supplier.schema.ts";
import type { updateSupplierInput } from "./schemas/update-supplier.schema.ts";

type SupplierWrite =
  | { operation: "create"; data: z.infer<typeof createSupplierInput> }
  | { operation: "update"; id: string; data: z.infer<typeof updateSupplierInput> };

export async function writeSupplier(
  prisma: PrismaClient,
  actor: { userId: string; sessionId: string },
  key: string,
  write: SupplierWrite,
) {
  const operation = write.operation;
  const mutation = {
    collection: "suppliers" as const,
    action: `supplier.${operation}` as const,
    operation,
    id: operation === "update" ? write.id : undefined,
    data: write.data,
  };
  return writeProcurement(prisma, actor, key, mutation, (transaction) => {
    const select = { id: true };
    return write.operation === "update"
      ? transaction.supplier.update({ where: { id: write.id }, data: write.data, select })
      : transaction.supplier.create({ data: write.data, select });
  });
}
