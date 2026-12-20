import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";

export const zoneSelect = { id: true, name: true, active: true, locations: { select: { locationId: true }, orderBy: { locationId: "asc" } } } as const;

export async function listConfiguredZones(prisma: PrismaClient, where: Prisma.ZoneWhereInput, page: number, limit: number) {
  return prisma.$transaction([prisma.zone.count({ where }), prisma.zone.findMany({ where, select: zoneSelect, orderBy: [{ name: "asc" }, { id: "asc" }], skip: (page - 1) * limit, take: limit })], { isolationLevel: "RepeatableRead" });
}

export async function findShippingZone(prisma: PrismaClient, id: string) {
  return prisma.zone.findUnique({ where: { id: id }, select: zoneSelect });
}
