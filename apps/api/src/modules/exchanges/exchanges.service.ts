import { queueOrderNotice } from "../notifications/services/notifications.service.ts";
import type { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { postReplacementCostIssues } from "../finance/services/inventory-cost.service.ts";
import { lockReservationWarehouses, lockSellableBalances } from "../inventory/repositories/stock-reservation.repository.ts";
import { lockOrderForTransition } from "../orders/repositories/orders.repository.ts";
import { ProcurementWriteError, writeProcurement } from "../procurement/procurement-write.ts";
import type { ReturnPolicy } from "../returns/policies/return-eligibility.policy.ts";
import { allocateClaim, writeCustomerReturn } from "../returns/returns.service.ts";
import { createExchange, createReplacementShipment, findExchangeForTransition, findReplacementVariant, markExchangeDispatched, rejectExchange, releaseReplacementHold, reserveExchangeStock } from "./exchanges.repository.ts";
import { isEqualPriceReplacement } from "./policies/exchange-eligibility.policy.ts";
import type { replacementActionInput } from "./schemas/approve-exchange.schema.ts";
import type { createExchangeInput } from "./schemas/create-exchange.schema.ts";

export function requestExchange(prisma: PrismaClient, customerId: string, key: string,
  input: z.infer<typeof createExchangeInput>, policy: ReturnPolicy) {
  return writeCustomerReturn(prisma, customerId, key, input, "exchange-request", async (tx, line, now) => {
    if (policy.excludedVariants.has(input.variantId)
      || !isEqualPriceReplacement(line, await findReplacementVariant(tx, input.variantId), now)) return null;
    const claim = await allocateClaim(tx, line, input, policy, now);
    if (!claim) return null;
    return createExchange(tx, claim.id, input.variantId);
  });
}

export function transitionExchange(prisma: PrismaClient, actor: { userId: string; sessionId: string }, key: string, id: string,
  input: z.infer<typeof replacementActionInput>, policy: ReturnPolicy) {
  return writeProcurement(prisma, actor, key, {
    collection: "exchanges", operation: "transition", action: `exchange.${input.action}`, id, data: input,
  }, async (tx) => {
    const reference = await findExchangeForTransition(tx, id);
    if (!reference || !await lockOrderForTransition(tx, reference.claim.line.orderId)) throw new ProcurementWriteError(404);
    const exchange = await findExchangeForTransition(tx, id);
    if (!exchange) throw new ProcurementWriteError(404);
    if (input.action === "reject") {
      if (exchange.status !== "requested" && exchange.status !== "reserved") throw new ProcurementWriteError(409);
      if (exchange.status === "reserved" && (exchange.reservation?.status !== "active" ||
        !await releaseReplacementHold(tx, exchange.reservation))) throw new ProcurementWriteError(409);
      const result = await rejectExchange(tx, id, input.reason);
      await queueOrderNotice(tx, "exchange.rejected", exchange.claim.line.orderId, id);
      return result;
    }
    if (input.action === "dispatch") {
      const hold = exchange.reservation;
      if (exchange.status !== "reserved" || exchange.shipmentId || exchange.claim.status !== "inspected"
        || !hold || hold.status !== "active" || exchange.stockId !== hold.stockId
        || hold.quantity !== exchange.claim.receivedQuantity) throw new ProcurementWriteError(409);
      const shipment = await createReplacementShipment(tx, {
        orderId: exchange.claim.line.orderId, warehouseId: hold.stock.warehouseId, tracking: input.tracking,
        evidenceReference: input.evidenceReference,
      });
      await postReplacementCostIssues(tx, {
        shipmentId: shipment.id, orderLineId: exchange.claim.line.id, variantId: exchange.variantId, actorId: actor.userId, hold,
      });
      await queueOrderNotice(tx, "exchange.dispatched", exchange.claim.line.orderId, shipment.id);
      return markExchangeDispatched(tx, id, shipment.id, input.reason);
    }
    const quantity = exchange.claim.receivedQuantity;
    if (exchange.status !== "requested" || exchange.claim.status !== "inspected" || !quantity
      || policy.excludedVariants.has(exchange.variantId)
      || !isEqualPriceReplacement(exchange.claim.line, await findReplacementVariant(tx, exchange.variantId), new Date())) {
      throw new ProcurementWriteError(409);
    }
    if (!(await lockReservationWarehouses(tx, [input.warehouseId])).length) throw new ProcurementWriteError(409);
    const [stock] = await lockSellableBalances(tx, [input.warehouseId], [exchange.variantId]);
    if (!stock || stock.free < quantity) throw new ProcurementWriteError(409);
    const result = await reserveExchangeStock(tx, { id, stockId: stock.id, lineId: exchange.claim.line.id, quantity, reason: input.reason });
    await queueOrderNotice(tx, "exchange.reserved", exchange.claim.line.orderId, id);
    return result;
  });
}
