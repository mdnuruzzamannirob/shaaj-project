import type { Prisma } from "../../generated/prisma/client.ts";

export function findOwnedReturnLine(database: Prisma.TransactionClient, lineId: string, customerId: string) {
  return database.orderLine.findFirst({
    where: { id: lineId, order: { customerId } },
    select: {
      id: true, orderId: true, quantity: true, variantId: true,
      shipmentLines: {
        where: { shipment: { status: "delivered" } },
        select: { quantity: true, shipment: { select: { id: true, deliveredAt: true } } },
      },
      returns: {
        where: { status: { notIn: ["cancelled", "rejected"] } },
        select: { quantity: true, allocations: { select: { shipmentId: true, quantity: true } } },
      },
      order: { select: { status: true, _count: { select: { shipments: { where: { status: "delivered" } } } }, events: {
        where: { status: "delivered" }, orderBy: { createdAt: "asc" }, take: 1, select: { createdAt: true },
      } } },
    },
  });
}

export function createReturnClaim(database: Prisma.TransactionClient, input: {
  lineId: string; quantity: number; reason: string; allocations: { shipmentId: string; quantity: number }[];
}) {
  const { allocations, ...data } = input;
  return database.returnClaim.create({
    data: { ...data, status: "requested", allocations: { createMany: { data: allocations } } },
    select: { id: true },
  });
}


export function findOwnedReturnOrderId(database: Prisma.TransactionClient, lineId: string, customerId: string) {
  return database.orderLine.findFirst({ where: { id: lineId, order: { customerId } }, select: { orderId: true } });
}
