import { queueOrderNotice } from "../../notifications/services/notifications.service.ts";
import type { z } from "zod";
import type { Prisma } from "../../../generated/prisma/client.ts";
import { lockActiveStock } from "../../inventory/repositories/inventory.repository.ts";
import { voidPendingCodCollection } from "../../payments/repositories/payments.repository.ts";
import {
  readReturnCostIssues, readReturnOrder, readShipment, recordRtoStart, recordReturnOrderEvent, restoreReturnIssue, setReturnShipmentStatus,
} from "../repositories/shipments.repository.ts";
import type { inspectReturnToOrigin, startReturnToOrigin } from "../schemas/return-to-origin.schema.ts";

export async function applyReturnToOrigin(
  tx: Prisma.TransactionClient,
  shipment: NonNullable<Awaited<ReturnType<typeof readShipment>>>,
  actorId: string,
  input: z.infer<typeof startReturnToOrigin> | z.infer<typeof inspectReturnToOrigin>,
) {
  if (!shipment.warehouseId || !shipment.lines.length || !shipment.dispatchedAt) return null;
  const reason = `${input.reason} [${input.evidenceReference}]`;
  if (input.action === "start-rto") {
    if (shipment.status !== "dispatched" && shipment.status !== "failed") return null;
    const result = await setReturnShipmentStatus(tx, shipment.id, "rto");
    await recordRtoStart(tx, shipment.orderId, reason);
    await queueOrderNotice(tx, "shipment.rto", shipment.orderId, shipment.id);
    return { ...result, evidenceReference: input.evidenceReference };
  }

  if (shipment.status !== "rto") return null;
  const issues = await readReturnCostIssues(tx, shipment.id);
  if (!issues.length || issues.length !== input.issues.length) return null;
  const conditions = new Map(input.issues.map((condition) => [condition.costIssueId, condition]));
  const issuedByLine = new Map<string, number>();
  for (const issue of issues) {
    const condition = conditions.get(issue.id);
    if (!condition || condition.sellable + condition.damaged !== issue.quantity
      || issue.lot.unitCost !== issue.unitCost || issue.lot.stock.warehouseId !== shipment.warehouseId) return null;
    issuedByLine.set(issue.orderLineId, (issuedByLine.get(issue.orderLineId) ?? 0) + issue.quantity);
  }
  if (issuedByLine.size !== shipment.lines.length
    || shipment.lines.some((line) => issuedByLine.get(line.orderLineId) !== line.quantity)) return null;

  await lockActiveStock(tx, [...new Set(issues.map(({ lot }) => lot.stockId))]);
  for (const issue of issues) {
    const { sellable, damaged } = conditions.get(issue.id)!;
    await restoreReturnIssue(tx, {
      shipmentId: shipment.id, issueId: issue.id, lotId: issue.lotId, stockId: issue.lot.stockId,
      receiptLineId: issue.lot.receiptLineId, orderLineId: issue.orderLineId, staffId: actorId, sellable, damaged, reason,
    });
  }
  const result = await setReturnShipmentStatus(tx, shipment.id, "returned");
  const order = await readReturnOrder(tx, shipment.orderId);
  const terminalByLine = new Map<string, number>();
  for (const parcel of order.shipments) {
    for (const line of parcel.lines) {
      terminalByLine.set(line.orderLineId, (terminalByLine.get(line.orderLineId) ?? 0) + line.quantity);
    }
  }
  const complete = order.lines.every((line) => terminalByLine.get(line.id) === line.quantity);
  const mixed = order.shipments.some(({ status }) => status === "delivered");
  const orderStatus = complete ? mixed ? "partially_returned" : "returned" : undefined;
  if (orderStatus === "returned" && order.paymentMethod === "cod") await voidPendingCodCollection(tx, shipment.orderId);
  await recordReturnOrderEvent(tx, shipment.orderId, reason, orderStatus, order.paymentMethod === "bkash" || order.paymentMethod === "sslcommerz");
  return { ...result, orderStatus: orderStatus ?? order.status };
}
