import type { z } from "zod";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { ProcurementWriteError, writeProcurement } from "../../procurement/procurement-write.ts";
import type { createWarehouseInput, updateWarehouseInput } from "../schemas/create-warehouse.schema.ts";

type WarehouseWrite =
  | { operation: "create"; data: z.infer<typeof createWarehouseInput> }
  | { operation: "update"; id: string; data: z.infer<typeof updateWarehouseInput> };

export async function saveWarehouse(
  prisma: PrismaClient,
  actor: { userId: string; sessionId: string },
  key: string,
  write: WarehouseWrite,
) {
  const { operation, data } = write;
  const id = write.operation === "update" ? write.id : undefined;
  return writeProcurement(prisma, actor, key, {
    collection: "warehouses", action: `warehouse.${operation}`, operation, id, data,
  }, async (transaction) => {
    const select = { id: true };
    if (write.operation === "create") {
      return transaction.warehouse.create({ data: write.data, select });
    }
    if (data.active === false) {
      const [warehouse] = await transaction.$queryRaw<{ id: string }[]>`
        SELECT id FROM warehouses WHERE id = ${write.id}::uuid FOR UPDATE
      `;
      if (!warehouse) throw new ProcurementWriteError(404);
      if (await transaction.stock.findFirst({
        where: {
          warehouseId: write.id,
          OR: [
            { onHand: { gt: 0 } },
            { lots: { some: { OR: [{ quarantineQty: { gt: 0 } }, { damagedQty: { gt: 0 } }] } } },
          ],
        },
        select,
      })) throw new ProcurementWriteError(409);
    }
    return transaction.warehouse.update({ where: { id: write.id }, data, select });
  });
}
