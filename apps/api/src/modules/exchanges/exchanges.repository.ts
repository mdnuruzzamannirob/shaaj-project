import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export async function findReplacementVariant(database: Prisma.TransactionClient, id: string) {
  await database.$queryRaw`SELECT v.id FROM variants v JOIN prices p ON p.variant_id = v.id WHERE v.id = ${id}::uuid FOR SHARE OF v, p`;
  return database.variant.findUnique({ where: { id }, select: { id: true, active: true, productId: true, price: true } });
}

export function createExchange(database: Prisma.TransactionClient, returnId: string, variantId: string) {
  return database.exchange.create({ data: { returnId, variantId, status: "requested" }, select: { id: true } });
}

export function findExchangeForTransition(database: Prisma.TransactionClient, id: string) {
  return database.exchange.findUnique({ where: { id }, select: {
    id: true, status: true, variantId: true, shipmentId: true, stockId: true,
    claim: { select: { status: true, receivedQuantity: true, line: {
      select: { id: true, orderId: true, variantId: true, unitPrice: true, variant: { select: { productId: true } } },
    } } },
    reservation: { select: { id: true, stockId: true, quantity: true, status: true, stock: { select: { warehouseId: true } } } },
  } });
}

export async function reserveExchangeStock(database: Prisma.TransactionClient, input: {
  id: string; stockId: string; lineId: string; quantity: number; reason: string;
}) {
  await database.stock.update({ where: { id: input.stockId }, data: { reserved: { increment: input.quantity } } });
  await database.reservation.create({ data: {
    exchangeId: input.id, stockId: input.stockId, lineId: input.lineId, quantity: input.quantity, status: "active",
  } });
  return database.exchange.update({ where: { id: input.id }, data: { stockId: input.stockId, status: "reserved", reason: input.reason },
    select: { id: true, status: true } });
}

export async function releaseReplacementHold(database: Prisma.TransactionClient, hold: { id: string; stockId: string; quantity: number }) {
  const updated = await database.stock.updateMany({ where: { id: hold.stockId, reserved: { gte: hold.quantity } },
    data: { reserved: { decrement: hold.quantity } } });
  if (updated.count) await database.reservation.update({ where: { id: hold.id }, data: { status: "released" } });
  return updated.count === 1;
}

export function rejectExchange(database: Prisma.TransactionClient, id: string, reason: string) {
  return database.exchange.update({ where: { id }, data: { status: "rejected", reason }, select: { id: true, status: true } });
}

const staffExchangeSelect = {
  id: true, returnId: true, variantId: true, status: true, createdAt: true, stockId: true, reason: true,
  reservation: { select: { quantity: true, status: true } },
  shipment: { select: { id: true, tracking: true, status: true, dispatchedAt: true } },
} satisfies Prisma.ExchangeSelect;

export async function listStaffExchanges(prisma: PrismaClient, query: { q: string; status?: string; page: number; limit: number }) {
  const where: Prisma.ExchangeWhereInput = { status: query.status, ...(query.q ? { OR: [
    { variant: { sku: { contains: query.q, mode: "insensitive" } } },
    { claim: { line: { order: { number: { contains: query.q, mode: "insensitive" } } } } },
  ] } : {}) };
  const [items, total] = await prisma.$transaction([
    prisma.exchange.findMany({ where, select: staffExchangeSelect, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip: (query.page - 1) * query.limit, take: query.limit }),
    prisma.exchange.count({ where }),
  ], { isolationLevel: "RepeatableRead" });
  return { items, total, page: query.page, limit: query.limit };
}

export function findStaffExchange(prisma: PrismaClient, id: string) {
  return prisma.exchange.findUnique({ where: { id }, select: {
    ...staffExchangeSelect,
    claim: { select: {
      costLinkStatus: true,
      costLinks: { select: { costIssueId: true, sellable: true, damaged: true }, orderBy: { costIssueId: "asc" } },
    } },
  } });
}


export function createReplacementShipment(database: Prisma.TransactionClient, input: {
  orderId: string; warehouseId: string; tracking: string; evidenceReference: string;
}) {
  const { evidenceReference, ...data } = input;
  return database.shipment.create({ data: {
    ...data, carrier: "Manual", status: "dispatched", dispatchedAt: new Date(), handoverReference: evidenceReference,
  }, select: { id: true } });
}

export function markExchangeDispatched(database: Prisma.TransactionClient, id: string, shipmentId: string, reason: string) {
  return database.exchange.update({ where: { id }, data: { shipmentId, reason, status: "dispatched" },
    select: { id: true, status: true, shipmentId: true, shipment: { select: { tracking: true } } } });
}

export async function listCustomerExchanges(prisma: PrismaClient, customerId: string, page: number, limit: number) {
  const where = { claim: { line: { order: { customerId } } } };
  const [items, total] = await prisma.$transaction([
    prisma.exchange.findMany({
      where, select: { id: true, status: true, shipment: { select: { tracking: true, status: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
    }),
    prisma.exchange.count({ where }),
  ], { isolationLevel: "RepeatableRead" });
  return { items, total, page, limit };
}
