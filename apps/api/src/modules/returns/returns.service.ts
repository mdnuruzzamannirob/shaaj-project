import { createHash } from "node:crypto";
import type { z } from "zod";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import { queueOrderNotice } from "../notifications/services/notifications.service.ts";
import { lockReservationWarehouses } from "../inventory/repositories/stock-reservation.repository.ts";
import { findOrderOperationRetry, lockOrderForTransition, recordOrderOperationRetry } from "../orders/repositories/orders.repository.ts";
import { ProcurementWriteError, writeProcurement } from "../procurement/procurement-write.ts";
import { eligibleReturnAllocations, type ReturnPolicy } from "./policies/return-eligibility.policy.ts";
import { recoverInspectedStock } from "./return-recovery.service.ts";
import { linkInspectedReturnCosts } from "./return-cost-link.service.ts";
import { createReturnClaim, findReturnLine, findReturnOrderId, findReturnToReview, saveReturnInspection, saveReturnReceipt, saveReturnReview } from "./returns.repository.ts";
import type { inspectReturnInput, receiveReturnInput, recoverReturnCostInput } from "./schemas/receive-return.schema.ts";
import type { reviewReturnInput } from "./schemas/approve-return.schema.ts";
import type { createGuestReturnInput, createReturnInput } from "./schemas/create-return.schema.ts";

export async function readReturnEligibility(prisma: PrismaClient, customerId: string, lineId: string, policy: ReturnPolicy) {
  const line = await prisma.$transaction((tx) => findReturnLine(tx, lineId, { customerId }), { isolationLevel: "RepeatableRead" });
  if (!line) return null;
  return { lineId, claimableQuantity: eligibleReturnAllocations(line, policy, new Date()).reduce((sum, part) => sum + part.quantity, 0) };
}

export function requestReturn(prisma: PrismaClient, customerId: string, key: string,
  input: z.infer<typeof createReturnInput>, policy: ReturnPolicy) {
  return writeCustomerReturn(prisma, customerId, key, input, "return-request", (tx, line, now) =>
    allocateClaim(tx, line, input, policy, now));
}

export function writeCustomerReturn(prisma: PrismaClient, customerId: string, key: string,
  input: z.infer<typeof createReturnInput>, operation: "return-request" | "exchange-request",
  create: (tx: Prisma.TransactionClient, line: ReturnLine, now: Date) => Promise<{ id: string } | null>) {
  return prisma.$transaction(async (tx) => {
    const reference = await findReturnOrderId(tx, input.lineId, { customerId });
    if (!reference || !await lockOrderForTransition(tx, reference.orderId)) return { status: 403 } as const;
    const line = await findReturnLine(tx, input.lineId, { customerId });
    if (!line) return { status: 403 } as const;
    const scope = `${operation}:${customerId}:${line.orderId}`;
    const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
    const now = new Date();
    const prior = await findOrderOperationRetry(tx, scope, key);
    if (prior && prior.expiresAt > now) {
      return prior.requestHash === requestHash ? { status: 200, body: prior.result } as const : { status: 409 } as const;
    }
    const result = await create(tx, line, now);
    if (!result) return { status: 409 } as const;
    await recordOrderOperationRetry(tx, { scope, key, requestHash, result, expiresAt: new Date(now.getTime() + 86_400_000) });
    return { status: 200, body: result } as const;
  });
}


type StaffActor = { userId: string; sessionId: string };
type ReturnLine = NonNullable<Awaited<ReturnType<typeof findReturnLine>>>;

export async function allocateClaim(tx: Prisma.TransactionClient, line: ReturnLine,
  input: z.infer<typeof createReturnInput> & { contactEvidenceReference?: string }, policy: ReturnPolicy, now: Date) {
  let remaining = input.quantity;
  const allocations = [];
  for (const available of eligibleReturnAllocations(line, policy, now)) {
    const quantity = Math.min(available.quantity, remaining);
    allocations.push({ shipmentId: available.shipmentId, quantity });
    remaining -= quantity;
    if (!remaining) break;
  }
  if (remaining) return null;
  return createReturnClaim(tx, { lineId: input.lineId, quantity: input.quantity, reason: input.reason,
    contactEvidenceReference: input.contactEvidenceReference, allocations });
}

export function requestGuestReturn(prisma: PrismaClient, actor: StaffActor, key: string,
  input: z.infer<typeof createGuestReturnInput>, policy: ReturnPolicy) {
  return writeProcurement(prisma, actor, key, {
    collection: "returns", operation: "create", action: "return.guest-request", data: input,
  }, async (tx) => {
    const guest = { customerId: null, guestHash: { not: null } };
    const reference = await findReturnOrderId(tx, input.lineId, guest);
    if (!reference || !await lockOrderForTransition(tx, reference.orderId)) throw new ProcurementWriteError(403);
    const line = await findReturnLine(tx, input.lineId, guest);
    const address = line?.order.address;
    if (!line || !address || Array.isArray(address) || typeof address !== "object" ||
      typeof address.phone !== "string" || !/^\+?\d{11,13}$/.test(address.phone)) throw new ProcurementWriteError(403);
    const result = await allocateClaim(tx, line, input, policy, new Date());
    if (!result) throw new ProcurementWriteError(409);
    return result;
  });
}

export function transitionReturn(prisma: PrismaClient, actor: StaffActor, key: string, id: string,
  input: z.infer<typeof reviewReturnInput | typeof receiveReturnInput | typeof inspectReturnInput | typeof recoverReturnCostInput>) {
  return writeProcurement(prisma, actor, key, {
    collection: "returns", operation: "transition", action: `return.${input.action}`, id, data: input,
    additionalPermission: ["inspect", "recover-cost"].includes(input.action) ? "quality-control.inspect" : undefined,
  }, async (tx) => {
    const reference = await findReturnToReview(tx, id);
    if (!reference || !await lockOrderForTransition(tx, reference.line.orderId)) throw new ProcurementWriteError(404);
    const current = await findReturnToReview(tx, id);
    if (!current) throw new ProcurementWriteError(409);
    if (input.action === "recover-cost") return recoverInspectedStock(tx, id, actor.userId, input.reason);
    if (input.action === "receive") {
      if (current.status !== "approved" || input.receivedQuantity > current.quantity) throw new ProcurementWriteError(409);
      const result = await saveReturnReceipt(tx, id, input.receivedQuantity, input.reason);
      await queueOrderNotice(tx, "return.received", current.line.orderId, id);
      return result;
    }
    if (input.action === "inspect") {
      if (current.status !== "received" || input.sellable + input.damaged !== current.receivedQuantity
        || !(await lockReservationWarehouses(tx, [input.warehouseId])).length) throw new ProcurementWriteError(409);
      const costLinkStatus = await linkInspectedReturnCosts(tx, id, input.sellable, input.damaged);
      const result = await saveReturnInspection(tx, id, { ...input, costLinkStatus });
      if (costLinkStatus === "linked") await recoverInspectedStock(tx, id, actor.userId, input.reason);
      await queueOrderNotice(tx, "return.inspected", current.line.orderId, id);
      return result;
    }
    if (current.status !== "requested") throw new ProcurementWriteError(409);
    if (input.action === "approve" && (
      current.allocations.some(({ shipment }) => shipment.status !== "delivered") ||
      current.allocations.reduce((sum, part) => sum + part.quantity, 0) !== current.quantity
    )) throw new ProcurementWriteError(409);
    const status = input.action === "approve" ? "approved" : "rejected";
    const result = await saveReturnReview(tx, id, status, input.reason);
    await queueOrderNotice(tx, `return.${status}`, current.line.orderId, id);
    return result;
  });
}
