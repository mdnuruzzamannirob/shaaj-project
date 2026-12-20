import type { Prisma } from "../../../generated/prisma/client.ts";
import { activeLocationScope } from "../../locations/locations.service.ts";

export async function eligibleShippingZone(tx: Prisma.TransactionClient, locationId: string) {
  const location = await tx.location.findFirst({
    where: { ...activeLocationScope(), id: locationId },
    select: { id: true, parentId: true, parent: { select: { parentId: true } } },
  });
  if (!location) return undefined;
  const ancestry = [location.id, location.parentId, location.parent?.parentId].filter((value): value is string => Boolean(value));
  const mappings = await tx.zoneLocation.findMany({ where: { locationId: { in: ancestry } }, select: { locationId: true, zoneId: true, zone: { select: { active: true } } } });
  const closest = ancestry.map((item) => mappings.find((mapping) => mapping.locationId === item)).find(Boolean);
  return closest?.zone.active ? closest.zoneId : undefined;
}
