import type { PrismaClient } from "../../../generated/prisma/client.ts";
import {
  findOrderOperationRetry,
  lockOrderForTransition,
  recordOrderOperationRetry,
} from "../../orders/repositories/orders.repository.ts";
import type {
  PathaoGateway,
  ShippingGateways,
} from "../interfaces/shipping-provider.interface.ts";
import {
  lockShipment,
  readShipment,
  shippingActor,
  updateProviderObservation,
} from "../repositories/shipments.repository.ts";
import { ShipmentError } from "./shipment.service.ts";

export async function syncProviderTracking(
  prisma: PrismaClient,
  gateways: ShippingGateways,
  actor: { userId: string; sessionId: string },
  id: string,
  key: string,
) {
  if (!(await shippingActor(prisma, actor, "shipping.sync")))
    throw new ShipmentError(403);
  const shipment = await readShipment(prisma, id);
  if (!shipment) throw new ShipmentError(404);
  const provider =
    shipment.carrier === "Pathao"
      ? gateways.pathao
      : shipment.carrier === "Steadfast"
        ? gateways.steadfast
        : shipment.carrier === "REDX" ? gateways.redx : undefined;
  if (!provider)
    throw new ShipmentError(shipment.carrier === "Manual" ? 409 : 503);
  const scope = `shipment-sync:${actor.userId}:${id}`;
  const prior = await findOrderOperationRetry(prisma, scope, key);
  if (prior && prior.expiresAt > new Date()) {
    if (!(await shippingActor(prisma, actor, "shipping.sync")))
      throw new ShipmentError(403);
    return prior.result;
  }
  if (shipment.providerState !== "booked" || !shipment.tracking)
    throw new ShipmentError(409);
  let evidence: Awaited<ReturnType<PathaoGateway["track"]>>;
  try {
    evidence = await provider.track(shipment.tracking, id);
  } catch {
    throw new ShipmentError(503);
  }
  return prisma.$transaction(async (tx) => {
    await lockOrderForTransition(tx, shipment.orderId);
    await lockShipment(tx, id);
    if (!(await shippingActor(tx, actor, "shipping.sync")))
      throw new ShipmentError(403);
    const retry = await findOrderOperationRetry(tx, scope, key);
    if (retry && retry.expiresAt > new Date()) return retry.result;
    const current = (await readShipment(tx, id))!;
    if (
      current.tracking !== evidence.tracking ||
      current.providerState !== "booked"
    )
      throw new ShipmentError(409);
    await updateProviderObservation(tx, id, evidence.status);
    const result = {
      tracking: evidence.tracking,
      status: current.status,
      providerStatus: evidence.status,
    };
    await recordOrderOperationRetry(tx, {
      scope,
      key,
      requestHash: "read-provider-status",
      result,
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    return result;
  });
}
