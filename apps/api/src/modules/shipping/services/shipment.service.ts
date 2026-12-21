import { queueOrderNotice } from "../../notifications/services/notifications.service.ts";
import { createHash } from "node:crypto";
import { applyShipmentDelivery } from "./shipment-delivery.service.ts";
import { applyReturnToOrigin } from "./return-to-origin.service.ts";
import type { z } from "zod";
import { Prisma, type PrismaClient } from "../../../generated/prisma/client.ts";
import { recordStaffMutation } from "../../audit/audit.service.ts";
import { postShipmentCostIssues } from "../../finance/services/inventory-cost.service.ts";
import { hasFulfillmentFundsAndRisk } from "../../orders/policies/order-status-transition.policy.ts";
import {
  findOrderOperationRetry,
  lockOrderForTransition,
  recordOrderOperationRetry,
} from "../../orders/repositories/orders.repository.ts";
import { ProcurementWriteError } from "../../procurement/procurement-write.ts";
import {
  activeShipmentWarehouse,
  cancelPreparedShipment,
  findFulfillmentOrder,
  insertShipment,
  lockShipment,
  readShipment,
  recordHandover,
  shipmentIssuedCosts,
  shippingActor,
} from "../repositories/shipments.repository.ts";
import type { createShipmentInput } from "../schemas/create-shipment.schema.ts";
import type { updateShipmentStatusInput } from "../schemas/update-shipment-status.schema.ts";

export class ShipmentError extends Error {
  readonly status: 400 | 403 | 404 | 409 | 503;
  constructor(status: 400 | 403 | 404 | 409 | 503) {
    super("Shipment rejected");
    this.status = status;
  }
}
export function readyForShipment(
  order: NonNullable<Awaited<ReturnType<typeof findFulfillmentOrder>>>,
) {
  return (
    order.status === "packed" &&
    hasFulfillmentFundsAndRisk(order) &&
    order.lines.length > 0 &&
    order.shipments.every(
      (shipment) => shipment.warehouseId !== null && shipment.lines.length > 0,
    ) &&
    order.lines.every(
      (line) =>
        line.reservations.every((hold) => hold.expiresAt === null) &&
        line.reservations.reduce((sum, hold) => sum + hold.quantity, 0) +
          line.costIssues.reduce((sum, issue) => sum + issue.quantity, 0) ===
          line.quantity,
    )
  );
}
async function mapShipmentError<T>(operation: () => Promise<T>) {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof ProcurementWriteError)
      throw new ShipmentError(error.status);
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      throw new ShipmentError(409);
    throw error;
  }
}
export function createPreparedShipment(
  prisma: PrismaClient,
  actor: { userId: string; sessionId: string },
  key: string,
  input: Extract<z.infer<typeof createShipmentInput>, { carrier: "Manual" }>,
) {
  const scope = `shipment-create:${actor.userId}:${input.orderId}`;
  const requestHash = createHash("sha256")
    .update(JSON.stringify(input))
    .digest("hex");
  return mapShipmentError(() =>
    prisma.$transaction(async (tx) => {
      if (!(await lockOrderForTransition(tx, input.orderId)))
        throw new ShipmentError(404);
      if (!(await shippingActor(tx, actor, "shipments.create")))
        throw new ShipmentError(403);
      const prior = await findOrderOperationRetry(tx, scope, key);
      if (prior && prior.expiresAt > new Date()) {
        if (prior.requestHash !== requestHash) throw new ShipmentError(409);
        return prior.result;
      }
      const order = (await findFulfillmentOrder(tx, input.orderId))!;
      if (
        !readyForShipment(order) ||
        !(await activeShipmentWarehouse(tx, input.warehouseId))
      )
        throw new ShipmentError(409);
      for (const line of input.lines) {
        const ordered = order.lines.find(({ id }) => id === line.orderLineId);
        if (!ordered) throw new ShipmentError(409);
        const held = ordered.reservations
          .filter((hold) => hold.stock.warehouseId === input.warehouseId)
          .reduce((sum, hold) => sum + hold.quantity, 0);
        const planned = order.shipments
          .filter((shipment) => shipment.warehouseId === input.warehouseId)
          .flatMap((shipment) => shipment.lines)
          .filter((item) => item.orderLineId === line.orderLineId)
          .reduce((sum, item) => sum + item.quantity, 0);
        if (line.quantity > held - planned) throw new ShipmentError(409);
      }
      const result = await insertShipment(tx, input);
      await recordStaffMutation(
        tx,
        actor.userId,
        "shipment.create",
        `shipments/${result.id}`,
      );
      await recordOrderOperationRetry(tx, {
        scope,
        key,
        requestHash,
        result,
        expiresAt: new Date(Date.now() + 86_400_000),
      });
      return result;
    }),
  );
}
export function transitionShipment(
  prisma: PrismaClient,
  actor: { userId: string; sessionId: string },
  id: string,
  key: string,
  input: Exclude<
    z.infer<typeof updateShipmentStatusInput>,
    { action: "reconcile-booking" }
  >,
) {
  const scope = `shipment-action:${actor.userId}:${id}`;
  const requestHash = createHash("sha256")
    .update(JSON.stringify(input))
    .digest("hex");
  return mapShipmentError(() =>
    prisma.$transaction(async (tx) => {
      const reference = await readShipment(tx, id);
      if (!reference) throw new ShipmentError(404);
      await lockOrderForTransition(tx, reference.orderId);
      await lockShipment(tx, id);
      if (!(await shippingActor(tx, actor, "shipments.transition")))
        throw new ShipmentError(403);
      if (input.action === "inspect-rto" && !(await shippingActor(tx, actor, "quality-control.inspect")))
        throw new ShipmentError(403);
      const prior = await findOrderOperationRetry(tx, scope, key);
      if (prior && prior.expiresAt > new Date()) {
        if (prior.requestHash !== requestHash) throw new ShipmentError(409);
        return prior.result;
      }
      const shipment = (await readShipment(tx, id))!;
      if (input.action === "deliver" || input.action === "start-rto" || input.action === "inspect-rto") {
        const result = input.action === "deliver"
          ? await applyShipmentDelivery(tx, shipment, input)
          : await applyReturnToOrigin(tx, shipment, actor.userId, input);
        if (!result) throw new ShipmentError(409);
        await recordStaffMutation(tx, actor.userId, `shipment.${input.action}`, `shipments/${id}`);
        await recordOrderOperationRetry(tx, { scope, key, requestHash, result, expiresAt: new Date(Date.now() + 86_400_000) });
        return result;
      }

      if (
        !["Manual", "Pathao", "Steadfast", "REDX"].includes(shipment.carrier) ||
        shipment.status !== "packed" ||
        (await shipmentIssuedCosts(tx, id))
      )
        throw new ShipmentError(409);
      let result: { id: string; status: string; orderStatus?: string };
      if (input.action === "cancel") {
        if (shipment.carrier !== "Manual") throw new ShipmentError(409);
        result = await cancelPreparedShipment(tx, id);
      } else {
        const order = (await findFulfillmentOrder(tx, shipment.orderId))!;
        if (
          !shipment.warehouseId ||
          !shipment.tracking ||
          !shipment.lines.length ||
          (shipment.carrier !== "Manual" &&
            shipment.providerState !== "booked") ||
          !readyForShipment(order)
        )
          throw new ShipmentError(409);
        await postShipmentCostIssues(tx, {
          shipmentId: id,
          warehouseId: shipment.warehouseId,
          actorId: actor.userId,
          lines: shipment.lines.map((line) => ({
            lineId: line.orderLineId,
            quantity: line.quantity,
          })),
        });
        const current = (await findFulfillmentOrder(tx, order.id))!;
        const complete = current.lines.every(
          (line) =>
            line.costIssues.reduce((sum, issue) => sum + issue.quantity, 0) ===
            line.quantity,
        );
        const orderStatus = complete ? "dispatched" : "packed";
        await recordHandover(
          tx,
          id,
          order.id,
          orderStatus,
          input.evidenceReference,
          input.reason,
        );
        result = { id, status: "dispatched", orderStatus };
        await queueOrderNotice(tx, "shipment.dispatched", order.id, id);
      }
      await recordStaffMutation(
        tx,
        actor.userId,
        input.action === "cancel" ? "shipment.cancel" : "shipment.dispatch",
        `shipments/${id}`,
      );
      await recordOrderOperationRetry(tx, {
        scope,
        key,
        requestHash,
        result,
        expiresAt: new Date(Date.now() + 86_400_000),
      });
      return result;
    }),
  );
}
