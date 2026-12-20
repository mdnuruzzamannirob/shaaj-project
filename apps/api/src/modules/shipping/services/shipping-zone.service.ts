import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { queryShippingMethods } from "../repositories/shipping-methods.repository.ts";
import { eligibleShippingZone } from "./eligible-shipping-zone.ts";

export function getEligibleShippingMethods(prisma: PrismaClient, locationId: string, page: number, limit: number) {
  return prisma.$transaction(async (tx) => {
    const zoneId = await eligibleShippingZone(tx, locationId);
    if (!zoneId) return { items: [], total: 0 };
    const [total, items] = await queryShippingMethods(tx, { zoneId, active: true }, page, limit);
    return { items, total };
  }, { isolationLevel: "RepeatableRead" });
}
