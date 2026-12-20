import type { z } from "zod";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { activeLocationScope } from "../../locations/locations.service.ts";
import { ProcurementWriteError, writeProcurement } from "../../procurement/procurement-write.ts";
import type { methodSchema, methodUpdate, zoneSchema, zoneUpdate } from "../schemas/create-shipping-zone.schema.ts";

export function saveShippingConfiguration(
  prisma: PrismaClient, actor: Parameters<typeof writeProcurement>[1], key: string,
  kind: "zones" | "shipping-methods", operation: "create" | "update",
  data: z.infer<typeof zoneUpdate> | z.infer<typeof methodUpdate>, targetId?: string,
) {
  return writeProcurement(prisma, actor, key, {
    collection: kind, action: kind === "zones" ? (operation === "create" ? "zone.create" : "zone.update") : (operation === "create" ? "shipping-method.create" : "shipping-method.update"), operation, id: targetId, data,
  }, async (tx) => {
    if (kind === "zones") {
      const value = data as z.infer<typeof zoneUpdate>;
      if (value.locationIds) {
        const count = await tx.location.count({ where: { ...activeLocationScope(), id: { in: value.locationIds } } });
        if (count !== value.locationIds.length) throw new ProcurementWriteError(400);
      }
      if (operation === "create") {
        const create = data as z.infer<typeof zoneSchema>;
        return tx.zone.create({ data: { name: create.name, active: create.active, locations: { create: create.locationIds.map((locationId) => ({ locationId })) } }, select: { id: true } });
      }
      await tx.$queryRaw`SELECT id FROM zones WHERE id = ${targetId}::uuid FOR UPDATE`;
      const zone = await tx.zone.update({ where: { id: targetId }, data: { name: value.name, active: value.active }, select: { id: true } });
      if (value.locationIds) {
        await tx.zoneLocation.deleteMany({ where: { zoneId: zone.id } });
        await tx.zoneLocation.createMany({ data: value.locationIds.map((locationId) => ({ locationId, zoneId: zone.id })) });
      }
      return zone;
    }
    const value = data as z.infer<typeof methodUpdate>;
    const methodData = { ...value, fee: value.fee === undefined ? undefined : BigInt(value.fee) };
    if (operation === "create") {
      const create = data as z.infer<typeof methodSchema>;
      return tx.shippingMethod.create({ data: { ...create, fee: BigInt(create.fee) }, select: { id: true } });
    }
    return tx.shippingMethod.update({ where: { id: targetId }, data: methodData, select: { id: true } });
  });
}
