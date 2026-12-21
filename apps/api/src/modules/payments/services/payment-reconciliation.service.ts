import { createHash } from "node:crypto";
import type { z } from "zod";
import { Prisma, type PrismaClient } from "../../../generated/prisma/client.ts";
import { recordStaffMutation } from "../../audit/audit.service.ts";
import { postSettlementFee } from "../../finance/services/finance.service.ts";
import { lockPaymentOrder } from "../repositories/payment-transactions.repository.ts";
import {
  findReconciliationSession, findSettlementRetry, insertSettlement, markPaymentCollected,
  readSettlementPayment, saveSettlementRetry,
} from "../repositories/payment-settlements.repository.ts";
import type { recordSettlementInput } from "../schemas/record-settlement.schema.ts";

export class PaymentReconciliationError extends Error {
  readonly status: 400 | 403 | 404 | 409;
  constructor(status: 400 | 403 | 404 | 409) { super("Settlement rejected"); this.status = status; }
}

export async function recordOnlineSettlement(prisma: PrismaClient, actor: { userId: string; sessionId: string },
  id: string, key: string, input: z.infer<typeof recordSettlementInput>) {
  const scope = `payment-settlement:${actor.userId}:${id}`;
  const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  try {
    return await prisma.$transaction(async (tx) => {
      const payment = await readSettlementPayment(tx, id);
      if (!payment) throw new PaymentReconciliationError(404);
      await lockPaymentOrder(tx, payment.orderId);
      if (!await findReconciliationSession(tx, actor)) throw new PaymentReconciliationError(403);
      const prior = await findSettlementRetry(tx, scope, key);
      if (prior && prior.expiresAt > new Date()) {
        if (prior.requestHash !== requestHash) throw new PaymentReconciliationError(409);
        return prior.result;
      }
      const current = (await readSettlementPayment(tx, id))!;
      const settledAt = new Date(input.settledAt);
      if (settledAt > new Date()) throw new PaymentReconciliationError(400);
      if (!["bkash", "sslcommerz"].includes(current.provider) || current.status !== "paid" || !current.verifiedAt ||
          !current.transactionReference || current.reviewReason || current.currency !== "BDT" ||
          BigInt(input.gross) !== current.amount || current.settlement) throw new PaymentReconciliationError(409);
      const result = await insertSettlement(tx, id, {
        reference: input.reference, gross: BigInt(input.gross), fee: BigInt(input.fee), net: BigInt(input.net), settledAt,
      });
      await markPaymentCollected(tx, id, settledAt);
      await postSettlementFee(tx, "settlement", result.id, BigInt(input.fee), settledAt);
      await recordStaffMutation(tx, actor.userId, "payment.settlement", `settlements/${result.id}`);
      await saveSettlementRetry(tx, { scope, key, requestHash, result, expiresAt: new Date(Date.now() + 86_400_000) });
      return result;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new PaymentReconciliationError(409);
    throw error;
  }
}
