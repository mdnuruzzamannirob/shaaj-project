import { createHash } from "node:crypto";
import type { z } from "zod";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { findOrderOperationRetry, lockOrderForTransition, recordOrderOperationRetry } from "../orders/repositories/orders.repository.ts";
import { eligibleReturnAllocations, type ReturnPolicy } from "./policies/return-eligibility.policy.ts";
import { createReturnClaim, findOwnedReturnLine, findOwnedReturnOrderId } from "./returns.repository.ts";
import type { createReturnInput } from "./schemas/create-return.schema.ts";

export async function readReturnEligibility(prisma: PrismaClient, customerId: string, lineId: string, policy: ReturnPolicy) {
  const line = await prisma.$transaction((tx) => findOwnedReturnLine(tx, lineId, customerId), { isolationLevel: "RepeatableRead" });
  if (!line) return null;
  return { lineId, claimableQuantity: eligibleReturnAllocations(line, policy, new Date()).reduce((sum, part) => sum + part.quantity, 0) };
}

export function requestReturn(prisma: PrismaClient, customerId: string, key: string,
  input: z.infer<typeof createReturnInput>, policy: ReturnPolicy) {
  return prisma.$transaction(async (tx) => {
    const reference = await findOwnedReturnOrderId(tx, input.lineId, customerId);
    if (!reference || !await lockOrderForTransition(tx, reference.orderId)) return { status: 403 } as const;
    const line = await findOwnedReturnLine(tx, input.lineId, customerId);
    if (!line) return { status: 403 } as const;
    const scope = `return-request:${customerId}:${line.orderId}`;
    const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
    const now = new Date();
    const prior = await findOrderOperationRetry(tx, scope, key);
    if (prior && prior.expiresAt > now) {
      return prior.requestHash === requestHash ? { status: 200, body: prior.result } as const : { status: 409 } as const;
    }
    let remaining = input.quantity;
    const allocations = [];
    for (const available of eligibleReturnAllocations(line, policy, now)) {
      const quantity = Math.min(available.quantity, remaining);
      allocations.push({ shipmentId: available.shipmentId, quantity });
      remaining -= quantity;
      if (!remaining) break;
    }
    if (remaining) return { status: 409 } as const;
    const result = await createReturnClaim(tx, { ...input, allocations });
    await recordOrderOperationRetry(tx, { scope, key, requestHash, result, expiresAt: new Date(now.getTime() + 86_400_000) });
    return { status: 200, body: result } as const;
  });
}
