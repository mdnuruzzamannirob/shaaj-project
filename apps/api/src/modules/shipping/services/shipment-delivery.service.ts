import type { z } from "zod";
import type { Prisma } from "../../../generated/prisma/client.ts";
import { deliveredMerchandiseAmount, postDeliveredCosts, postDeliveredRevenue } from "../../finance/services/cogs.service.ts";
import { queueOrderNotice } from "../../notifications/services/notifications.service.ts";
import {
  readDeliveryIssues, readDeliveryOrder, readShipment, saveDeliveredOrder, saveExchangeDelivery, saveShipmentDelivery,
} from "../repositories/shipments.repository.ts";
import type { updateShipmentStatusInput } from "../schemas/update-shipment-status.schema.ts";

type Shipment = NonNullable<Awaited<ReturnType<typeof readShipment>>>;
type DeliveryInput = Extract<z.infer<typeof updateShipmentStatusInput>, { action: "deliver" }>;

export async function applyShipmentDelivery(tx: Prisma.TransactionClient, shipment: Shipment, input: DeliveryInput) {
  const deliveredAt = new Date(input.deliveredAt);
  if (shipment.status !== "dispatched" || !shipment.tracking || !shipment.dispatchedAt ||
      !shipment.warehouseId || deliveredAt < shipment.dispatchedAt || deliveredAt > new Date()) return null;

  const order = await readDeliveryOrder(tx, shipment.orderId);
  const { exchanges, costIssues } = await readDeliveryIssues(tx, shipment.id);
  const exchange = exchanges[0];
  if (exchanges.length > 1 || (exchange && exchange.status !== "dispatched")) return null;
  if (!exchange && !["packed", "dispatched"].includes(order.status)) return null;

  const issued = new Map<string, number>();
  for (const issue of costIssues) {
    if (issue.role !== (exchange ? "replacement" : "sale") || issue.quantity <= 0 || issue.unitCost < 0n ||
        issue.lot.unitCost !== issue.unitCost || issue.lot.stock.warehouseId !== shipment.warehouseId) return null;
    issued.set(issue.orderLineId, (issued.get(issue.orderLineId) ?? 0) + issue.quantity);
  }
  if (exchange) {
    if (issued.size !== 1 || issued.get(exchange.claim.lineId) !== exchange.claim.receivedQuantity) return null;
  } else if (!shipment.lines.length || issued.size !== shipment.lines.length ||
      shipment.lines.some((line) => issued.get(line.orderLineId) !== line.quantity)) return null;

  let orderStatus = order.status;
  let orderDeliveredAt = deliveredAt;
  let shippingRevenue: bigint | null = null;
  const revenues: { eventKey: string; amount: bigint }[] = [];
  if (!exchange) {
    const priorDelivered = new Map<string, number>();
    const returned = new Map<string, number>();
    for (const parcel of order.shipments) {
      if (parcel.status === "delivered" && parcel.deliveredAt && parcel.deliveredAt > orderDeliveredAt) orderDeliveredAt = parcel.deliveredAt;
      const totals = parcel.status === "returned" ? returned : priorDelivered;
      for (const line of parcel.lines) totals.set(line.orderLineId, (totals.get(line.orderLineId) ?? 0) + line.quantity);
    }
    const delivered = new Map(priorDelivered);
    for (const parcelLine of shipment.lines) {
      const line = order.lines.find(({ id }) => id === parcelLine.orderLineId);
      if (!line || line.unitPrice === null || line.discount === null || line.discount < 0n ||
          line.quantity <= 0 || line.unitPrice * BigInt(line.quantity) < line.discount) return null;
      const prior = priorDelivered.get(line.id) ?? 0;
      if (prior + parcelLine.quantity + (returned.get(line.id) ?? 0) > line.quantity) return null;
      delivered.set(line.id, prior + parcelLine.quantity);
      revenues.push({
        eventKey: `shipment:${shipment.id}:line:${line.id}:revenue`,
        amount: deliveredMerchandiseAmount({ ...line, unitPrice: line.unitPrice, discount: line.discount }, prior, parcelLine.quantity),
      });
    }
    if (order.lines.every((line) => delivered.get(line.id) === line.quantity)) {
      if (order.shipping === null || order.shipping < 0n) return null;
      shippingRevenue = order.shipping;
      orderStatus = "delivered";
    } else if (order.lines.every((line) => (delivered.get(line.id) ?? 0) + (returned.get(line.id) ?? 0) === line.quantity)) {
      orderStatus = "partially_returned";
    }
  }

  await saveShipmentDelivery(tx, shipment.id, deliveredAt, input.evidenceReference);
  await postDeliveredCosts(tx, deliveredAt, costIssues);
  for (const { eventKey, amount } of revenues) await postDeliveredRevenue(tx, deliveredAt, eventKey, amount);
  if (exchange) {
    await saveExchangeDelivery(tx, exchange.id);
    await queueOrderNotice(tx, "exchange.delivered", shipment.orderId, exchange.id);
  } else if (orderStatus === "delivered" || orderStatus === "partially_returned") {
    await saveDeliveredOrder(tx, shipment.orderId, orderStatus, input.reason, orderDeliveredAt);
    if (shippingRevenue !== null) {
      await postDeliveredRevenue(tx, orderDeliveredAt, `order:${shipment.orderId}:shipping:revenue`, shippingRevenue);
      await queueOrderNotice(tx, "order.delivered", shipment.orderId);
    }
  }
  return { id: shipment.id, status: "delivered", orderStatus, deliveredAt: deliveredAt.toISOString() };
}
