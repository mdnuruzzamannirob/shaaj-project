import type { Prisma } from "../../../generated/prisma/client.ts";
import type { methodSelect } from "../repositories/shipping-methods.repository.ts";
import type { zoneSelect } from "../repositories/shipping-zones.repository.ts";

export function zoneResponse({ locations, ...zone }: Prisma.ZoneGetPayload<{ select: typeof zoneSelect }>) {
  return { ...zone, locationIds: locations.map((item) => item.locationId) };
}

export function methodResponse(method: Prisma.ShippingMethodGetPayload<{ select: typeof methodSelect }>) {
  const fee = Number(method.fee);
  if (!Number.isSafeInteger(fee)) throw new RangeError("Shipping fee exceeds safe integer range");
  return { ...method, fee };
}
