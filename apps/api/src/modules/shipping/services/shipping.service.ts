import { createHash } from "node:crypto";
import { z } from "zod";
import { Prisma, type PrismaClient } from "../../../generated/prisma/client.ts";
import { PathaoRequestError } from "../../../integrations/shipping/pathao/pathao.client.ts";
import { RedxRequestError } from "../../../integrations/shipping/redx/redx.client.ts";
import { SteadfastRequestError } from "../../../integrations/shipping/steadfast/steadfast.client.ts";
import { recordStaffMutation } from "../../audit/audit.service.ts";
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
  activeShipmentWarehouse,
  findFulfillmentOrder,
  finishProviderAttempt,
  insertProviderAttempt,
  lockShipment,
  readShipment,
  shippingActor,
} from "../repositories/shipments.repository.ts";
import type { createShipmentInput } from "../schemas/create-shipment.schema.ts";
import { readyForShipment, ShipmentError } from "./shipment.service.ts";

const recipient = z.object({
  recipient: z.string().trim().min(1).max(100),
  phone: z.string().regex(/^(?:\+88)?01[3-9]\d{8}$/),
  street: z.string().trim().min(10).max(500),
});
export async function bookProviderShipment(
  prisma: PrismaClient,
  gateways: ShippingGateways,
  actor: { userId: string; sessionId: string },
  key: string,
  input: Exclude<z.infer<typeof createShipmentInput>, { carrier: "Manual" }>,
) {
  const pathao = input.carrier === "Pathao" ? gateways.pathao : undefined;
  const steadfast =
    input.carrier === "Steadfast" ? gateways.steadfast : undefined;
  const redx = input.carrier === "REDX" ? gateways.redx : undefined;
  if (!pathao && !steadfast && !redx) throw new ShipmentError(503);
  const scope = `shipment-create:${actor.userId}:${input.orderId}`;
  const requestHash = createHash("sha256")
    .update(JSON.stringify(input))
    .digest("hex");
  const expiresAt = new Date(Date.now() + 86_400_000);
  const prepared = await prisma.$transaction(async (tx) => {
    if (!(await lockOrderForTransition(tx, input.orderId)))
      throw new ShipmentError(404);
    if (!(await shippingActor(tx, actor, "shipments.create")))
      throw new ShipmentError(403);
    const prior = await findOrderOperationRetry(tx, scope, key);
    if (prior && prior.expiresAt > new Date()) {
      if (prior.requestHash !== requestHash) throw new ShipmentError(409);
      const result = prior.result;
      if (
        !result ||
        typeof result !== "object" ||
        Array.isArray(result) ||
        typeof result.id !== "string"
      )
        throw new ShipmentError(409);
      const saved = await readShipment(tx, result.id);
      if (saved?.providerState === "booked" && saved.tracking)
        return {
          complete: true as const,
          result: { id: saved.id, status: "packed", tracking: saved.tracking },
        };
      throw new ShipmentError(saved?.providerState === "failed" ? 503 : 409);
    }
    const order = (await findFulfillmentOrder(tx, input.orderId))!;
    const address = recipient.safeParse(order.address);
    if (
      !readyForShipment(order) ||
      !address.success ||
      !(
        pathao?.stores.has(input.warehouseId) ||
        redx?.stores.has(input.warehouseId) ||
        steadfast?.warehouseId === input.warehouseId
      ) ||
      (steadfast && address.data.street.length > 250) ||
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
    const cod = order.paymentMethod === "cod";
    if (
      cod &&
      (order.total === null ||
        order.total % 100n !== 0n ||
        order.shipments.length > 0 ||
        order.lines.length !== input.lines.length ||
        order.lines.some(
          (line) =>
            input.lines.find((item) => item.orderLineId === line.id)
              ?.quantity !== line.quantity ||
            line.costIssues.length > 0 ||
            line.reservations.some(
              (hold) => hold.stock.warehouseId !== input.warehouseId,
            ),
        ))
    )
      throw new ShipmentError(409);
    const attempt = await insertProviderAttempt(tx, {
      carrier: input.carrier,
      orderId: order.id,
      warehouseId: input.warehouseId,
      lines: input.lines,
    });
    await recordStaffMutation(
      tx,
      actor.userId,
      "shipment.create",
      `shipments/${attempt.id}`,
    );
    await recordOrderOperationRetry(tx, {
      scope,
      key,
      requestHash,
      expiresAt,
      result: { id: attempt.id, status: "initializing" },
    });
    const booking = {
      warehouseId: input.warehouseId,
      reference: attempt.id,
      recipient: {
        name: address.data.recipient,
        phone: address.data.phone,
        address: address.data.street,
      },
      codPaisa: cod ? order.total! : 0n,
    };
    return { complete: false as const, id: attempt.id, booking };
  });
  if (prepared.complete) return prepared.result;
  let evidence: Awaited<ReturnType<PathaoGateway["book"]>> | undefined;
  let uncertain = false;
  try {
    evidence =
      pathao && input.carrier === "Pathao"
        ? await pathao.book({
            ...prepared.booking,
            cityId: input.recipientCityId,
            zoneId: input.recipientZoneId,
            areaId: input.recipientAreaId,
            units: input.lines.reduce((sum, line) => sum + line.quantity, 0),
            weight: input.itemWeight,
          })
        : redx && input.carrier === "REDX"
          ? await redx.book({
            ...prepared.booking, areaId: input.deliveryAreaId, area: input.deliveryArea,
            weightGrams: input.weightGrams, declaredValueTaka: input.declaredValueTaka,
          })
          : await steadfast!.book(prepared.booking);
  } catch (error) {
    uncertain =
      !(
        error instanceof PathaoRequestError ||
        error instanceof SteadfastRequestError || error instanceof RedxRequestError
      ) || error.uncertain;
  }
  const finalize = () =>
    prisma.$transaction(async (tx) => {
      await lockOrderForTransition(tx, input.orderId);
      await lockShipment(tx, prepared.id);
      const known = (await readShipment(tx, prepared.id))!;
      if (known.providerState === "booked" && known.tracking) {
        if (!evidence || evidence.tracking === known.tracking)
          return {
            result: {
              id: known.id,
              status: "packed",
              tracking: known.tracking,
            },
            allowed: Boolean(
              await shippingActor(tx, actor, "shipments.create"),
            ),
          };
        evidence = undefined;
        uncertain = true;
      }
      await finishProviderAttempt(
        tx,
        prepared.id,
        evidence
          ? {
              status: "packed",
              providerState: "booked",
              tracking: evidence.tracking,
              providerStatus: evidence.status,
            }
          : {
              status: uncertain ? "booking_review" : "cancelled",
              providerState: uncertain ? "review" : "failed",
            },
      );
      const result = {
        id: prepared.id,
        status: evidence
          ? "packed"
          : uncertain
            ? "booking_review"
            : "cancelled",
        ...(evidence ? { tracking: evidence.tracking } : {}),
      };
      await recordOrderOperationRetry(tx, {
        scope,
        key,
        requestHash,
        expiresAt,
        result,
      });
      await recordStaffMutation(
        tx,
        actor.userId,
        evidence
          ? "shipment.book"
          : uncertain
            ? "shipment.booking-review"
            : "shipment.booking-failed",
        `shipments/${prepared.id}`,
      );
      return {
        result,
        allowed: Boolean(await shippingActor(tx, actor, "shipments.create")),
      };
    });
  let finalized;
  try {
    finalized = await finalize();
  } catch (error) {
    if (
      !(error instanceof Prisma.PrismaClientKnownRequestError) ||
      error.code !== "P2002"
    )
      throw error;
    evidence = undefined;
    uncertain = true;
    finalized = await finalize();
  }
  if (!finalized.allowed) throw new ShipmentError(403);
  if (!evidence) throw new ShipmentError(503);
  return finalized.result;
}

export async function reconcileProviderBooking(
  prisma: PrismaClient,
  gateways: ShippingGateways,
  actor: { userId: string; sessionId: string },
  id: string,
  key: string,
  input: { action: "reconcile-booking"; reason: string; tracking: string },
) {
  if (!(await shippingActor(prisma, actor, "shipments.transition")))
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
  const scope = `shipment-action:${actor.userId}:${id}`;
  const requestHash = createHash("sha256")
    .update(JSON.stringify(input))
    .digest("hex");
  const prior = await findOrderOperationRetry(prisma, scope, key);
  if (prior && prior.expiresAt > new Date()) {
    if (prior.requestHash !== requestHash) throw new ShipmentError(409);
    return prior.result;
  }
  const eligible = (state: typeof shipment) =>
    state.providerState === "review" ||
    (state.providerState === "initializing" &&
      state.createdAt.getTime() <= Date.now() - 60_000);
  if (!eligible(shipment)) throw new ShipmentError(409);
  let evidence: Awaited<ReturnType<PathaoGateway["track"]>>;
  try {
    evidence = await provider.track(input.tracking, id);
  } catch {
    throw new ShipmentError(503);
  }
  try {
    return await prisma.$transaction(async (tx) => {
      await lockOrderForTransition(tx, shipment.orderId);
      await lockShipment(tx, id);
      if (!(await shippingActor(tx, actor, "shipments.transition")))
        throw new ShipmentError(403);
      const retry = await findOrderOperationRetry(tx, scope, key);
      if (retry && retry.expiresAt > new Date()) {
        if (retry.requestHash !== requestHash) throw new ShipmentError(409);
        return retry.result;
      }
      if (!eligible((await readShipment(tx, id))!))
        throw new ShipmentError(409);
      await finishProviderAttempt(tx, id, {
        status: "packed",
        providerState: "booked",
        tracking: evidence.tracking,
        providerStatus: evidence.status,
      });
      const result = { id, status: "packed", tracking: evidence.tracking };
      await recordStaffMutation(
        tx,
        actor.userId,
        "shipment.booking-reconciled",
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
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      throw new ShipmentError(409);
    throw error;
  }
}
