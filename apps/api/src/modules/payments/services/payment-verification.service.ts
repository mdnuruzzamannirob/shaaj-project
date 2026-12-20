import { createHash, timingSafeEqual } from "node:crypto";
import { Prisma, type PrismaClient } from "../../../generated/prisma/client.ts";
import type { BkashCompletedPayment, BkashProvider } from "../../../integrations/payment/bkash/bkash.provider.ts";
import { lockCheckoutOrder } from "../../orders/repositories/orders.repository.ts";
import {
  claimBkashExecution, confirmVerifiedBkashOrder, findBkashAttempt, readBkashVerificationState, recordBkashReview,
} from "../repositories/payment-transactions.repository.ts";

type VerificationStatus = 200 | 403 | 409 | 503;

function hasCallbackProof(signature: string, proof: string | null) {
  if (!proof || !/^[a-f0-9]{64}$/.test(proof)) return false;
  return timingSafeEqual(createHash("sha256").update(signature).digest(), Buffer.from(proof, "hex"));
}

async function fetchVerifiedPayment(bkash: BkashProvider, reference: string, token: string, execute: boolean) {
  if (execute) {
    try {
      const completed = await bkash.executePayment(reference, token);
      if (completed) return completed;
    } catch {
      // Execute may have captured the payment before its response was interrupted.
    }
  }
  return bkash.queryPayment(reference, token);
}

async function settleBkashAttempt(
  prisma: PrismaClient, attempt: { id: string; orderId: string }, evidence: BkashCompletedPayment,
): Promise<VerificationStatus> {
  return prisma.$transaction(async (transaction) => {
    await lockCheckoutOrder(transaction, attempt.orderId);
    const now = new Date();
    const state = await readBkashVerificationState(transaction, attempt.id, now);
    if (state.verifiedAt) return 200;
    if (state.status === "review") return 409;
    const { order } = state;
    if (evidence.reference !== state.reference || evidence.invoice !== order.number || evidence.currency !== "BDT" ||
        state.currency !== "BDT" || evidence.amount !== state.amount || order.total !== evidence.amount ||
        order.paymentMethod !== "bkash") {
      await recordBkashReview(transaction, attempt.id, "verification_mismatch");
      return 409;
    }

    const liveHold = state.status === "pending" && order.status === "awaiting_payment"
      && order.expiresAt !== null && order.expiresAt > now && order.lines.length > 0
      && order.lines.every(({ quantity, reservations }) =>
        reservations.reduce((held, reservation) => held + reservation.quantity, 0) === quantity);
    if (!liveHold) {
      await recordBkashReview(transaction, attempt.id, "hold_unavailable", {
        transactionReference: evidence.transactionReference, verifiedAt: now,
      });
      return 200;
    }

    await confirmVerifiedBkashOrder(transaction, attempt.id, order.id, evidence.transactionReference, now);
    return 200;
  });
}

export async function verifyBkashCallback(
  prisma: PrismaClient, bkash: BkashProvider, reference: string, signature: string,
): Promise<VerificationStatus> {
  const attempt = await findBkashAttempt(prisma, reference);
  if (!attempt || !hasCallbackProof(signature, attempt.callbackProof)) return 403;
  if (attempt.verifiedAt) return 200;
  if (attempt.status === "review") return 409;

  let evidence: BkashCompletedPayment | null;
  try {
    const token = await bkash.accessToken();
    const execute = await prisma.$transaction(async (transaction) => {
      await lockCheckoutOrder(transaction, attempt.orderId);
      return (await claimBkashExecution(transaction, attempt.id, new Date())).count === 1;
    });
    evidence = await fetchVerifiedPayment(bkash, reference, token, execute);
  } catch {
    return 503;
  }
  if (!evidence) return 503;

  try {
    return await settleBkashAttempt(prisma, attempt, evidence);
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    await prisma.$transaction(async (transaction) => {
      await lockCheckoutOrder(transaction, attempt.orderId);
      await recordBkashReview(transaction, attempt.id, "duplicate_transaction_reference");
    });
    return 409;
  }
}
