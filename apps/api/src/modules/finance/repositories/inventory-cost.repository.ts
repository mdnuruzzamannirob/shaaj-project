import type { Prisma } from "../../../generated/prisma/client.ts";

const issueSelection = {
  id: true, shipmentId: true, orderLineId: true, lotId: true, quantity: true, unitCost: true,
  lot: { select: { stock: { select: { warehouseId: true } } } },
} as const;
const issueOrder = [{ orderLineId: "asc" }, { id: "asc" }] satisfies Prisma.CostIssueOrderByWithRelationInput[];

export function findShipmentOrder(transaction: Prisma.TransactionClient, shipmentId: string) {
  return transaction.shipment.findUnique({ where: { id: shipmentId }, select: { orderId: true } });
}

export async function lockShipmentOrder(transaction: Prisma.TransactionClient, shipmentId: string, orderId: string) {
  const [order] = await transaction.$queryRaw<{ status: string }[]>`
    SELECT status FROM orders WHERE id = ${orderId}::uuid FOR UPDATE
  `;
  const [shipment] = await transaction.$queryRaw<{ status: string }[]>`
    SELECT status FROM shipments WHERE id = ${shipmentId}::uuid AND order_id = ${orderId}::uuid FOR UPDATE
  `;
  return { order, shipment };
}

export function listShipmentCostIssues(transaction: Prisma.TransactionClient, shipmentId: string) {
  return transaction.costIssue.findMany({
    where: { shipmentId }, select: issueSelection, orderBy: issueOrder,
  });
}

export function listShipmentHolds(transaction: Prisma.TransactionClient, orderId: string, warehouseId: string, lineIds: string[]) {
  return transaction.reservation.findMany({
    where: {
      lineId: { in: lineIds }, line: { orderId: orderId }, status: "active", exchangeId: null, stock: { warehouseId },
    },
    select: { id: true, quantity: true, lineId: true, stockId: true, line: { select: { variantId: true } } },
    orderBy: [{ stockId: "asc" }, { id: "asc" }],
  });
}

export async function persistShipmentCostIssues(
  transaction: Prisma.TransactionClient,
  movements: Prisma.MovementCreateManyInput[],
  issues: Prisma.CostIssueCreateManyInput[],
) {
  await transaction.movement.createMany({ data: movements });
  await transaction.costIssue.createMany({ data: issues });
}

export function decrementIssuedLot(transaction: Prisma.TransactionClient, id: string, quantity: number) {
  return transaction.stockLot.update({ where: { id }, data: { sellableQty: { decrement: quantity } } });
}
export function updateIssuedReservation(transaction: Prisma.TransactionClient, id: string, data: Prisma.ReservationUpdateInput) {
  return transaction.reservation.update({ where: { id }, data });
}
export function decrementIssuedStock(transaction: Prisma.TransactionClient, id: string, quantity: number) {
  return transaction.stock.update({ where: { id }, data: { onHand: { decrement: quantity }, reserved: { decrement: quantity } } });
}
