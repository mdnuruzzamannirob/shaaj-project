import { z } from "zod";
import type { Prisma } from "../../../generated/prisma/client.ts";
import { lockActiveStock } from "../../inventory/repositories/inventory.repository.ts";
import { selectFifoSellableLots } from "../../inventory/repositories/stock-lot.repository.ts";
import { ProcurementWriteError } from "../../procurement/procurement-write.ts";

const id = z.uuid().transform((value) => value.toLowerCase());
const lineInput = z.strictObject({ lineId: id, quantity: z.int().min(1).max(2_147_483_647) });
const shipmentCostsInput = z.strictObject({
  shipmentId: id,
  warehouseId: id,
  actorId: id,
  lines: z.array(lineInput).min(1).max(100)
    .refine((lines) => new Set(lines.map(({ lineId }) => lineId)).size === lines.length),
});

const issueSelection = {
  id: true, shipmentId: true, orderLineId: true, lotId: true, quantity: true, unitCost: true,
  lot: { select: { stock: { select: { warehouseId: true } } } },
} as const;
const issueOrder = [{ orderLineId: "asc" }, { id: "asc" }] satisfies Prisma.CostIssueOrderByWithRelationInput[];

export async function postShipmentCostIssues(
  transaction: Prisma.TransactionClient,
  input: z.input<typeof shipmentCostsInput>,
) {
  const parsed = shipmentCostsInput.safeParse(input);
  if (!parsed.success) throw new ProcurementWriteError(400);
  const { shipmentId, warehouseId, actorId, lines } = parsed.data;
  const source = await transaction.shipment.findUnique({ where: { id: shipmentId }, select: { orderId: true } });
  if (!source) throw new ProcurementWriteError(404);

  const [order] = await transaction.$queryRaw<{ status: string }[]>`
    SELECT status FROM orders WHERE id = ${source.orderId}::uuid FOR UPDATE
  `;
  const [shipment] = await transaction.$queryRaw<{ status: string }[]>`
    SELECT status FROM shipments WHERE id = ${shipmentId}::uuid AND order_id = ${source.orderId}::uuid FOR UPDATE
  `;
  if (!order || !shipment) throw new ProcurementWriteError(404);

  const prior = await transaction.costIssue.findMany({
    where: { shipmentId }, select: issueSelection, orderBy: issueOrder,
  });
  if (prior.length) {
    const totals = new Map<string, number>();
    for (const issue of prior) {
      if (issue.lot.stock.warehouseId !== warehouseId) throw new ProcurementWriteError(409);
      totals.set(issue.orderLineId, (totals.get(issue.orderLineId) ?? 0) + issue.quantity);
    }
    if (totals.size !== lines.length || lines.some((line) => totals.get(line.lineId) !== line.quantity)) {
      throw new ProcurementWriteError(409);
    }
    return prior;
  }
  if (!["confirmed", "packed"].includes(order.status) || shipment.status !== "packed") throw new ProcurementWriteError(409);

  const lineIds = lines.map(({ lineId }) => lineId);
  const held = await transaction.reservation.findMany({
    where: {
      lineId: { in: lineIds }, line: { orderId: source.orderId }, status: "active", stock: { warehouseId },
    },
    select: { id: true, quantity: true, lineId: true, stockId: true, line: { select: { variantId: true } } },
    orderBy: [{ stockId: "asc" }, { id: "asc" }],
  });
  if (!held.length) throw new ProcurementWriteError(409);
  const stocks = await lockActiveStock(transaction, [...new Set(held.map(({ stockId }) => stockId))]);
  const taken = new Map<string, number>();
  const portions = [];
  for (const line of lines) {
    let remaining = line.quantity;
    for (const reservation of held) {
      if (remaining === 0) break;
      if (reservation.lineId !== line.lineId) continue;
      const stock = stocks.get(reservation.stockId);
      const quantity = Math.min(remaining, reservation.quantity);
      const used = (taken.get(reservation.stockId) ?? 0) + quantity;
      if (!stock || stock.variantId !== reservation.line.variantId || used > stock.onHand || used > stock.reserved) {
        throw new ProcurementWriteError(409);
      }
      taken.set(reservation.stockId, used);
      portions.push({ reservation, quantity });
      remaining -= quantity;
    }
    if (remaining > 0) throw new ProcurementWriteError(409);
  }

  const issues: Prisma.CostIssueCreateManyInput[] = [];
  const movements: Prisma.MovementCreateManyInput[] = [];
  for (const { reservation, quantity } of portions) {
    const allocated = await selectFifoSellableLots(transaction, reservation.stockId, quantity);
    for (const { lot, quantity: units } of allocated) {
      await transaction.stockLot.update({ where: { id: lot.id }, data: { sellableQty: { decrement: units } } });
      const operationKey = `shipment:${shipmentId}:${reservation.id}:${lot.id}`;
      issues.push({
        lotId: lot.id, shipmentId, orderLineId: reservation.lineId, quantity: units,
        unitCost: lot.unitCost, role: "sale", operationKey,
      });
      movements.push({
        stockId: reservation.stockId, lotId: lot.id, receiptLineId: lot.receiptLineId, orderLineId: reservation.lineId,
        staffId: actorId, kind: "shipment_handover", delta: -units, reason: "Reserved units handed over",
        reference: shipmentId, operationKey,
      });
    }
    await transaction.reservation.update({
      where: { id: reservation.id },
      data: quantity === reservation.quantity
        ? { status: "consumed", expiresAt: null }
        : { quantity: { decrement: quantity }, expiresAt: null },
    });
  }
  for (const [stockId, quantity] of taken) {
    await transaction.stock.update({
      where: { id: stockId }, data: { onHand: { decrement: quantity }, reserved: { decrement: quantity } },
    });
  }
  await transaction.movement.createMany({ data: movements });
  await transaction.costIssue.createMany({ data: issues });
  return transaction.costIssue.findMany({ where: { shipmentId }, select: issueSelection, orderBy: issueOrder });
}
