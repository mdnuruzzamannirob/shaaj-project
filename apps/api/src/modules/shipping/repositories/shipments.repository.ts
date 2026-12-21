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
  deliveredAt: true,
  deliveryReference: true,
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
            where: { status: "active", exchangeId: null },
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

export function readReturnCostIssues(database: Prisma.TransactionClient, shipmentId: string) {
  return database.costIssue.findMany({
    where: { shipmentId, role: "sale" },
    select: {
      id: true, lotId: true, orderLineId: true, quantity: true, unitCost: true,
      lot: { select: { stockId: true, receiptLineId: true, unitCost: true, stock: { select: { warehouseId: true } } } },
    },
    orderBy: { id: "asc" },
  });
}

export async function restoreReturnIssue(database: Prisma.TransactionClient, input: {
  shipmentId: string; issueId: string; lotId: string; stockId: string; receiptLineId: string;
  orderLineId: string; staffId: string; sellable: number; damaged: number; reason: string;
}) {
  await database.stockLot.update({ where: { id: input.lotId }, data: {
    sellableQty: { increment: input.sellable }, damagedQty: { increment: input.damaged },
  } });
  if (input.sellable) {
    await database.stock.update({ where: { id: input.stockId }, data: { onHand: { increment: input.sellable } } });
  }
  const movements = [
    { kind: "rto_sellable", delta: input.sellable },
    { kind: "rto_damaged", delta: input.damaged },
  ].filter(({ delta }) => delta > 0);
  await database.movement.createMany({ data: movements.map(({ kind, delta }) => ({
    stockId: input.stockId, lotId: input.lotId, receiptLineId: input.receiptLineId, orderLineId: input.orderLineId,
    staffId: input.staffId, reason: input.reason, reference: input.shipmentId,
    operationKey: `${kind}:${input.issueId}`, kind, delta,
  })) });
}

export function readReturnOrder(database: Prisma.TransactionClient, orderId: string) {
  return database.order.findUniqueOrThrow({ where: { id: orderId }, select: {
    status: true, paymentMethod: true,
    lines: { select: { id: true, quantity: true } },
    shipments: { where: { status: { in: ["returned", "delivered"] }, exchanges: { none: {} } },
      select: { status: true, lines: { select: { orderLineId: true, quantity: true } } } },
  } });
}

export function setReturnShipmentStatus(database: Prisma.TransactionClient, id: string, status: "rto" | "returned") {
  return database.shipment.update({ where: { id }, data: { status }, select: { id: true, status: true } });
}

export async function recordReturnOrderEvent(database: Prisma.TransactionClient, orderId: string, reason: string,
  orderStatus: "returned" | "partially_returned" | undefined, reviewRefund: boolean) {
  if (orderStatus) await database.order.update({ where: { id: orderId }, data: { status: orderStatus } });
  await database.orderEvent.createMany({ data: [
    { orderId, reason, status: "rto" },
    ...(orderStatus ? [{ orderId, reason, status: orderStatus }] : []),
    ...(reviewRefund ? [{ orderId, reason, status: "rto_refund_review" }] : []),
  ] });
}

export function recordRtoStart(database: Prisma.TransactionClient, orderId: string, reason: string) {
  return database.orderEvent.create({ data: { orderId, reason, status: "rto_started" } });
}

export function readDeliveryOrder(database: Prisma.TransactionClient, orderId: string) {
  return database.order.findUniqueOrThrow({ where: { id: orderId }, select: {
    status: true, shipping: true,
    lines: { select: { id: true, quantity: true, unitPrice: true, discount: true } },
    shipments: {
      where: { exchanges: { none: {} }, OR: [{ status: "returned" }, { status: "delivered", deliveredAt: { not: null } }] },
      select: { status: true, deliveredAt: true, lines: { select: { orderLineId: true, quantity: true } } },
    },
  } });
}

export function readDeliveryIssues(database: Prisma.TransactionClient, shipmentId: string) {
  return database.shipment.findUniqueOrThrow({ where: { id: shipmentId }, select: {
    exchanges: { select: { id: true, status: true, claim: { select: { lineId: true, receivedQuantity: true } } }, take: 2 },
    costIssues: {
      select: { id: true, orderLineId: true, quantity: true, unitCost: true, role: true,
        lot: { select: { unitCost: true, stock: { select: { warehouseId: true } } } },
      },
    },
  } });
}

export function saveShipmentDelivery(database: Prisma.TransactionClient, id: string, deliveredAt: Date, deliveryReference: string) {
  return database.shipment.update({ where: { id }, data: { status: "delivered", deliveredAt, deliveryReference } });
}

export async function saveDeliveredOrder(database: Prisma.TransactionClient, id: string,
  status: "delivered" | "partially_returned", reason: string, deliveredAt: Date) {
  await database.order.update({ where: { id }, data: { status } });
  await database.orderEvent.create({ data: { orderId: id, status, reason, createdAt: deliveredAt } });
}

export function saveExchangeDelivery(database: Prisma.TransactionClient, id: string) {
  return database.exchange.update({ where: { id }, data: { status: "completed" } });
}
