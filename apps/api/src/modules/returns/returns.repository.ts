import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";

export function findReturnLine(database: Prisma.TransactionClient, lineId: string, order: Prisma.OrderWhereInput) {
  return database.orderLine.findFirst({
    where: { id: lineId, order },
    select: {
      id: true, orderId: true, quantity: true, variantId: true, unitPrice: true, variant: { select: { productId: true } },
      shipmentLines: {
        where: { shipment: { status: "delivered" } },
        select: { quantity: true, shipment: { select: { id: true, deliveredAt: true } } },
      },
      returns: {
        where: { status: { notIn: ["cancelled", "rejected"] } },
        select: { quantity: true, allocations: { select: { shipmentId: true, quantity: true } } },
      },
      order: { select: { status: true, address: true, _count: { select: { shipments: { where: { status: "delivered", exchanges: { none: {} } } } } }, events: {
        where: { status: "delivered" }, orderBy: { createdAt: "asc" }, take: 1, select: { createdAt: true },
      } } },
    },
  });
}

export function createReturnClaim(database: Prisma.TransactionClient, input: {
  lineId: string; quantity: number; reason: string; contactEvidenceReference?: string; allocations: { shipmentId: string; quantity: number }[];
}) {
  const { allocations, ...data } = input;
  return database.returnClaim.create({
    data: { ...data, status: "requested", allocations: { createMany: { data: allocations } } },
    select: { id: true },
  });
}


export function findReturnOrderId(database: Prisma.TransactionClient, lineId: string, order: Prisma.OrderWhereInput) {
  return database.orderLine.findFirst({ where: { id: lineId, order }, select: { orderId: true } });
}


const staffReturnSelect = {
  id: true, lineId: true, quantity: true, reason: true, status: true, createdAt: true,
  reviewReason: true, reviewedAt: true,
} satisfies Prisma.ReturnClaimSelect;

export function findStaffReturn(database: Prisma.TransactionClient, id: string) {
  return database.returnClaim.findUnique({ where: { id }, select: { ...staffReturnSelect, contactEvidenceReference: true, receivedAt: true, receivedQuantity: true, receiptReason: true,
    sellable: true, damaged: true, inspectionReason: true, inspectedAt: true, inspectionWarehouseId: true,
    costLinkStatus: true, inventoryRecoveredAt: true, costLinks: { select: { costIssueId: true, sellable: true, damaged: true }, orderBy: { costIssueId: "asc" } },
  } });
}

export async function listStaffReturns(prisma: PrismaClient, query: { q: string; status?: string; page: number; limit: number }) {
  const where: Prisma.ReturnClaimWhereInput = {
    status: query.status,
    ...(query.q ? { OR: [
      { reason: { contains: query.q, mode: "insensitive" } },
      { line: { order: { number: { contains: query.q, mode: "insensitive" } } } },
    ] } : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.returnClaim.findMany({ where, select: staffReturnSelect, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip: (query.page - 1) * query.limit, take: query.limit }),
    prisma.returnClaim.count({ where }),
  ], { isolationLevel: "RepeatableRead" });
  return { items, total, page: query.page, limit: query.limit };
}

export function findReturnToReview(database: Prisma.TransactionClient, id: string) {
  return database.returnClaim.findUnique({ where: { id }, select: {
    status: true, quantity: true, receivedQuantity: true, line: { select: { orderId: true } },
    allocations: { select: { quantity: true, shipment: { select: { status: true } } } },
  } });
}

export function saveReturnReview(database: Prisma.TransactionClient, id: string, status: "approved" | "rejected", reason: string) {
  return database.returnClaim.update({ where: { id }, data: { status, reviewReason: reason, reviewedAt: new Date() },
    select: { id: true, status: true } });
}


export function saveReturnReceipt(database: Prisma.TransactionClient, id: string, quantity: number, reason: string) {
  return database.returnClaim.update({ where: { id }, data: {
    status: "received", receivedQuantity: quantity, receivedAt: new Date(), receiptReason: reason,
  }, select: { id: true, status: true } });
}

export function saveReturnInspection(database: Prisma.TransactionClient, id: string,
  input: { sellable: number; damaged: number; reason: string; warehouseId: string; costLinkStatus: "linked" | "unavailable" }) {
  return database.returnClaim.update({ where: { id }, data: {
    status: "inspected", sellable: input.sellable, damaged: input.damaged, inspectionReason: input.reason,
    inspectionWarehouseId: input.warehouseId, inspectedAt: new Date(), costLinkStatus: input.costLinkStatus,
  }, select: { id: true, status: true } });
}

export function readReturnCostSources(database: Prisma.TransactionClient, id: string) {
  return database.returnClaim.findUniqueOrThrow({
    where: { id },
    select: {
      lineId: true,
      allocations: { select: {
        quantity: true, shipmentId: true,
        shipment: { select: { status: true, deliveredAt: true } },
      } },
    },
  });
}

export function readOriginalIssueCapacity(database: Prisma.TransactionClient, lineId: string, shipmentIds: string[]) {
  return database.costIssue.findMany({
    where: { orderLineId: lineId, shipmentId: { in: shipmentIds }, role: "sale" },
    select: {
      id: true, shipmentId: true, quantity: true,
      returnLinks: { select: { sellable: true, damaged: true } },
    },
    orderBy: [{ lot: { receivedAt: "asc" } }, { id: "asc" }],
  });
}

export function readUnlinkedReturnAllocations(database: Prisma.TransactionClient, id: string, lineId: string, shipmentIds: string[]) {
  return database.returnClaimAllocation.findMany({
    where: { returnId: { not: id }, shipmentId: { in: shipmentIds }, claim: {
      lineId, status: { in: ["inspected", "completed"] }, costLinks: { none: {} },
    } },
    select: { quantity: true, shipmentId: true },
  });
}

export function saveReturnCostLinks(database: Prisma.TransactionClient, returnId: string,
  links: { costIssueId: string; sellable: number; damaged: number }[]) {
  return database.returnCostLink.createMany({ data: links.map((link) => ({ ...link, returnId })) });
}

export function readReturnRecovery(database: Prisma.TransactionClient, id: string) {
  return database.returnClaim.findUniqueOrThrow({ where: { id }, select: {
    id: true, status: true, costLinkStatus: true, inventoryRecoveredAt: true, inspectedAt: true,
    inspectionWarehouseId: true, receivedQuantity: true, sellable: true, damaged: true,
    line: { select: { id: true, variantId: true } },
    costLinks: { select: {
      sellable: true, damaged: true,
      costIssue: { select: {
        id: true, unitCost: true, quantity: true,
        lot: { select: { receiptLineId: true, receivedAt: true, unitCost: true } },
      } },
    }, orderBy: { costIssueId: "asc" } },
  } });
}

export function markReturnInventoryRecovered(database: Prisma.TransactionClient, id: string) {
  return database.returnClaim.update({
    where: { id }, data: { inventoryRecoveredAt: new Date() }, select: { id: true, status: true },
  });
}

export async function ensureRecoveryStock(database: Prisma.TransactionClient, warehouseId: string, variantId: string) {
  await database.stock.createMany({ data: { warehouseId, variantId }, skipDuplicates: true });
  return database.stock.findUniqueOrThrow({
    where: { warehouseId_variantId: { warehouseId, variantId } }, select: { id: true },
  });
}

export async function restoreInspectedCostLink(database: Prisma.TransactionClient, input: {
  returnId: string; costIssueId: string; stockId: string; receiptLineId: string; orderLineId: string;
  unitCost: bigint; receivedAt: Date; sellable: number; damaged: number; staffId: string; reason: string;
}) {
  const { returnId, costIssueId, stockId, receiptLineId, orderLineId, unitCost, receivedAt, sellable, damaged, staffId, reason } = input;
  const lot = await database.stockLot.upsert({
    where: { receiptLineId_stockId: { receiptLineId, stockId } },
    create: { receiptLineId, stockId, unitCost, receivedAt, sellableQty: sellable, damagedQty: damaged },
    update: { sellableQty: { increment: sellable }, damagedQty: { increment: damaged } },
    select: { id: true, unitCost: true },
  });
  if (lot.unitCost !== unitCost) return false;
  if (sellable) await database.stock.update({ where: { id: stockId }, data: { onHand: { increment: sellable } } });
  await database.movement.createMany({ data: [
    { kind: "customer_return_sellable", delta: sellable },
    { kind: "customer_return_damaged", delta: damaged },
  ].filter(({ delta }) => delta > 0).map(({ kind, delta }) => ({
    lotId: lot.id, stockId, receiptLineId, orderLineId, staffId, reason, kind, delta,
    reference: returnId, operationKey: `return:${returnId}:${costIssueId}:${kind}`,
  })) });
  return true;
}
