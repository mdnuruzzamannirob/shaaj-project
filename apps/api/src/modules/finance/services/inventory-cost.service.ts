import { z } from "zod";
import type { Prisma } from "../../../generated/prisma/client.ts";
import { lockActiveStock } from "../../inventory/repositories/inventory.repository.ts";
import { selectFifoSellableLots } from "../../inventory/repositories/stock-lot.repository.ts";
import { ProcurementWriteError } from "../../procurement/procurement-write.ts";
import { decrementIssuedLot, decrementIssuedStock, updateIssuedReservation, findShipmentOrder, listShipmentCostIssues, listShipmentHolds, lockShipmentOrder, persistShipmentCostIssues } from "../repositories/inventory-cost.repository.ts";

const id = z.uuid().transform((value) => value.toLowerCase());
const lineInput = z.strictObject({ lineId: id, quantity: z.int().min(1).max(2_147_483_647) });
const shipmentCostsInput = z.strictObject({
  shipmentId: id,
  warehouseId: id,
  actorId: id,
  lines: z.array(lineInput).min(1).max(100)
    .refine((lines) => new Set(lines.map(({ lineId }) => lineId)).size === lines.length),
});

export async function postShipmentCostIssues(
  transaction: Prisma.TransactionClient,
  input: z.input<typeof shipmentCostsInput>,
) {
  const parsed = shipmentCostsInput.safeParse(input);
  if (!parsed.success) throw new ProcurementWriteError(400);
  const { shipmentId, warehouseId, actorId, lines } = parsed.data;
  const source = await findShipmentOrder(transaction, shipmentId);
  if (!source) throw new ProcurementWriteError(404);

  const { order, shipment } = await lockShipmentOrder(transaction, shipmentId, source.orderId);
  if (!order || !shipment) throw new ProcurementWriteError(404);

  const prior = await listShipmentCostIssues(transaction, shipmentId);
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
  const held = await listShipmentHolds(transaction, source.orderId, warehouseId, lineIds);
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
      await decrementIssuedLot(transaction, lot.id, units);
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
    await updateIssuedReservation(transaction, reservation.id, quantity === reservation.quantity
      ? { status: "consumed", expiresAt: null }
      : { quantity: { decrement: quantity }, expiresAt: null });
  }
  for (const [stockId, quantity] of taken) {
    await decrementIssuedStock(transaction, stockId, quantity);
  }
  await persistShipmentCostIssues(transaction, movements, issues);
  return listShipmentCostIssues(transaction, shipmentId);
}

export async function postReplacementCostIssues(transaction: Prisma.TransactionClient, input: {
  shipmentId: string; orderLineId: string; variantId: string; actorId: string;
  hold: { id: string; stockId: string; quantity: number };
}) {
  const { hold, shipmentId, orderLineId, actorId } = input;
  const stock = (await lockActiveStock(transaction, [hold.stockId])).get(hold.stockId);
  if (!stock || stock.variantId !== input.variantId || stock.onHand < hold.quantity || stock.reserved < hold.quantity) {
    throw new ProcurementWriteError(409);
  }

  const issues: Prisma.CostIssueCreateManyInput[] = [];
  const movements: Prisma.MovementCreateManyInput[] = [];
  for (const { lot, quantity } of await selectFifoSellableLots(transaction, hold.stockId, hold.quantity)) {
    await decrementIssuedLot(transaction, lot.id, quantity);
    const operationKey = `replacement:${shipmentId}:${lot.id}`;
    issues.push({ shipmentId, orderLineId, lotId: lot.id, quantity, unitCost: lot.unitCost, role: "replacement", operationKey });
    movements.push({
      stockId: hold.stockId, lotId: lot.id, receiptLineId: lot.receiptLineId, orderLineId, staffId: actorId,
      kind: "replacement_handover", delta: -quantity, reason: "Reserved replacement handed over", reference: shipmentId, operationKey,
    });
  }
  await decrementIssuedStock(transaction, hold.stockId, hold.quantity);
  await updateIssuedReservation(transaction, hold.id, { status: "consumed", expiresAt: null });
  await persistShipmentCostIssues(transaction, movements, issues);
}
