import type { Prisma } from "../../../generated/prisma/client.ts";
const shipmentFields = {
  id: true,
  createdAt: true,
  orderId: true,
  providerState: true,
  providerStatus: true,
  providerCheckedAt: true,
  carrier: true,
  tracking: true,
  status: true,
  warehouseId: true,
  dispatchedAt: true,
  lines: {
    select: { orderLineId: true, quantity: true },
    orderBy: { orderLineId: "asc" },
  },
} satisfies Prisma.ShipmentSelect;
export function readShipment(database: Prisma.TransactionClient, id: string) {
  return database.shipment.findUnique({
    where: { id },
    select: shipmentFields,
  });
}
export function lockShipment(database: Prisma.TransactionClient, id: string) {
  return database.$queryRaw`SELECT id FROM shipments WHERE id = ${id}::uuid FOR UPDATE`;
}
export function findFulfillmentOrder(
  database: Prisma.TransactionClient,
  id: string,
) {
  return database.order.findUnique({
    where: { id },
    select: {
      id: true,
      address: true,
      status: true,
      riskStatus: true,
      paymentMethod: true,
      total: true,
      payments: {
        select: {
          provider: true,
          status: true,
          amount: true,
          currency: true,
          verifiedAt: true,
          reviewReason: true,
        },
      },
      lines: {
        select: {
          id: true,
          quantity: true,
          reservations: {
            where: { status: "active" },
            select: {
              quantity: true,
              expiresAt: true,
              stock: { select: { warehouseId: true } },
            },
          },
          costIssues: { where: { role: "sale" }, select: { quantity: true } },
        },
      },
      shipments: {
        where: {
          status: {
            in: ["packed", "booked", "initializing", "booking_review"],
          },
        },
        select: {
          id: true,
          warehouseId: true,
          lines: { select: { orderLineId: true, quantity: true } },
        },
      },
    },
  });
}
export function activeShipmentWarehouse(
  database: Prisma.TransactionClient,
  id: string,
) {
  return database.warehouse.findFirst({
    where: { id, active: true },
    select: { id: true },
  });
}
export function shippingActor(
  database: Prisma.TransactionClient,
  actor: { userId: string; sessionId: string },
  permission: string,
) {
  return database.session.findFirst({
    where: {
      id: actor.sessionId,
      userId: actor.userId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
      user: {
        kind: "STAFF",
        status: "ACTIVE",
        roles: {
          some: {
            role: {
              permissions: { some: { permission: { code: permission } } },
            },
          },
        },
      },
    },
    select: { id: true },
  });
}
export function insertShipment(
  database: Prisma.TransactionClient,
  data: {
    orderId: string;
    warehouseId: string;
    carrier: string;
    tracking: string;
    lines: { orderLineId: string; quantity: number }[];
  },
) {
  const { lines, ...shipment } = data;
  return database.shipment.create({
    data: { ...shipment, status: "packed", lines: { create: lines } },
    select: { id: true, status: true },
  });
}
export function cancelPreparedShipment(
  database: Prisma.TransactionClient,
  id: string,
) {
  return database.shipment.update({
    where: { id },
    data: { status: "cancelled" },
    select: { id: true, status: true },
  });
}
export function shipmentIssuedCosts(
  database: Prisma.TransactionClient,
  shipmentId: string,
) {
  return database.costIssue.count({ where: { shipmentId } });
}
export async function recordHandover(
  database: Prisma.TransactionClient,
  id: string,
  orderId: string,
  orderStatus: string,
  evidenceReference: string,
  reason: string,
) {
  await database.shipment.update({
    where: { id },
    data: {
      status: "dispatched",
      handoverReference: evidenceReference,
      dispatchedAt: new Date(),
    },
  });
  await database.order.update({
    where: { id: orderId },
    data: { status: orderStatus },
  });
  await database.orderEvent.create({
    data: { orderId, status: orderStatus, reason },
  });
}
export async function listShipments(
  database: Prisma.TransactionClient,
  query: { q: string; page: number; limit: number },
) {
  const where: Prisma.ShipmentWhereInput = {
    OR: [
      { tracking: { contains: query.q, mode: "insensitive" } },
      { order: { number: { contains: query.q, mode: "insensitive" } } },
    ],
  };
  const [items, total] = await Promise.all([
    database.shipment.findMany({
      where,
      select: shipmentFields,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    database.shipment.count({ where }),
  ]);
  return { items, total, page: query.page, limit: query.limit };
}

export function insertProviderAttempt(
  database: Prisma.TransactionClient,
  data: {
    carrier: "Pathao" | "Steadfast" | "REDX";
    orderId: string;
    warehouseId: string;
    lines: { orderLineId: string; quantity: number }[];
  },
) {
  const { lines, ...shipment } = data;
  return database.shipment.create({
    data: {
      ...shipment,
      status: "initializing",
      providerState: "initializing",
      lines: { create: lines },
    },
    select: { id: true },
  });
}
export function finishProviderAttempt(
  database: Prisma.TransactionClient,
  id: string,
  data: {
    status: string;
    providerState: string;
    tracking?: string;
    providerStatus?: string;
  },
) {
  return database.shipment.update({
    where: { id },
    data,
    select: shipmentFields,
  });
}
export function updateProviderObservation(
  database: Prisma.TransactionClient,
  id: string,
  status: string,
) {
  return database.shipment.update({
    where: { id },
    data: { providerStatus: status, providerCheckedAt: new Date() },
    select: shipmentFields,
  });
}
