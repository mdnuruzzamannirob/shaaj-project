import { createHash } from "node:crypto";
import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { recordStaffMutation } from "../../audit/audit.service.ts";
import { hasPackingPrerequisites } from "../policies/order-status-transition.policy.ts";
import {
  findOrderOperationRetry, findOrderToPack, findPackingActor, lockOrderForTransition,
  recordOrderOperationRetry, recordOrderPacking,
} from "../repositories/orders.repository.ts";

export class OrderPackingError extends Error {
  readonly status: 403 | 404 | 409;
  constructor(status: 403 | 404 | 409) { super("Packing rejected"); this.status = status; }
}
export function packOrder(prisma: PrismaClient, actor: { userId: string; sessionId: string }, id: string, key: string, reason: string) {
  const scope = `order-pack:${actor.userId}:${id}`;
  const requestHash = createHash("sha256").update(reason).digest("hex");
  return prisma.$transaction(async (tx) => {
    if (!await lockOrderForTransition(tx, id)) throw new OrderPackingError(404);
    if (!await findPackingActor(tx, actor)) throw new OrderPackingError(403);
    const prior = await findOrderOperationRetry(tx, scope, key);
    if (prior && prior.expiresAt > new Date()) {
      if (prior.requestHash !== requestHash) throw new OrderPackingError(409);
      return prior.result;
    }
    const order = (await findOrderToPack(tx, id))!;
    if (order.status !== "confirmed" || !hasPackingPrerequisites(order)) throw new OrderPackingError(409);
    await recordOrderPacking(tx, id, reason);
    await recordStaffMutation(tx, actor.userId, "order.pack", `orders/${id}`);
    const result = { id, status: "packed" };
    await recordOrderOperationRetry(tx, { scope, key, requestHash, result, expiresAt: new Date(Date.now() + 86_400_000) });
    return result;
  });
}
