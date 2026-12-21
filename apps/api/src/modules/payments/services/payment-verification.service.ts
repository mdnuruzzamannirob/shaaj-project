import { queueOrderNotice } from "../../notifications/services/notifications.service.ts";
import { createHash, timingSafeEqual } from "node:crypto";
import { Prisma, type PrismaClient } from "../../../generated/prisma/client.ts";
import type { BkashProvider } from "../../../integrations/payment/bkash/bkash.provider.ts";
import type { SslcommerzProvider } from "../../../integrations/payment/sslcommerz/sslcommerz.provider.ts";
import {
  claimBkashExecution, confirmVerifiedOrder, lockPaymentOrder, findGatewayAttempt, readPaymentVerificationState, recordPaymentReview,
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

type VerifiedPayment = {
  reference: string; transactionReference: string; amount: bigint; currency: string;
} & (
  { provider: "bkash"; invoice?: string }
  | { provider: "sslcommerz"; validationId: string; originalAmount: bigint; originalCurrency: string; flagged: boolean }
);

async function settleVerifiedAttempt(
  prisma: PrismaClient, attempt: { id: string; orderId: string }, evidence: VerifiedPayment,
): Promise<VerificationStatus> {
  return prisma.$transaction(async (transaction) => {
    await lockPaymentOrder(transaction, attempt.orderId);
    const now = new Date();
    const state = await readPaymentVerificationState(transaction, attempt.id, now);
    if (state.verifiedAt) return 200;
    if (state.reviewReason) return 409;
    const { order } = state;
    const fieldsMatch = evidence.provider === "bkash" ? evidence.invoice === order.number
      : evidence.originalAmount === evidence.amount && evidence.originalCurrency === "BDT";
    if (evidence.reference !== state.reference || !fieldsMatch || evidence.currency !== "BDT" ||
        state.currency !== "BDT" || evidence.amount !== state.amount || order.total !== evidence.amount ||
        order.paymentMethod !== evidence.provider) {
      await recordPaymentReview(transaction, attempt.id, "verification_mismatch");
      return 409;
    }

    const liveHold = state.status === "pending" && order.status === "awaiting_payment"
      && order.expiresAt !== null && order.expiresAt > now && order.lines.length > 0
      && order.lines.every(({ quantity, reservations }) =>
        reservations.reduce((held, reservation) => held + reservation.quantity, 0) === quantity);
    const savedEvidence = {
      transactionReference: evidence.transactionReference, verifiedAt: now,
      gatewayValidationId: evidence.provider === "sslcommerz" ? evidence.validationId : undefined,
    };
    if (!liveHold) {
      await recordPaymentReview(transaction, attempt.id, "hold_unavailable", savedEvidence);
      return 200;
    }

    const reason = evidence.provider === "bkash" ? "Verified bKash payment" : "Verified SSLCommerz payment";
    await confirmVerifiedOrder(transaction, attempt.id, order.id, reason,
      evidence.provider === "sslcommerz" && evidence.flagged, savedEvidence);
    await queueOrderNotice(transaction, "payment.verified", order.id, attempt.id);
    return 200;
  });
}

async function settleOrReviewDuplicate(
  prisma: PrismaClient, attempt: { id: string; orderId: string }, evidence: VerifiedPayment,
): Promise<VerificationStatus> {
  try {
    return await settleVerifiedAttempt(prisma, attempt, evidence);
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    await prisma.$transaction(async (transaction) => {
      await lockPaymentOrder(transaction, attempt.orderId);
      await recordPaymentReview(transaction, attempt.id, "duplicate_transaction_reference");
    });
    return 409;
  }
}

export async function verifyBkashCallback(
  prisma: PrismaClient, bkash: BkashProvider, reference: string, signature: string,
): Promise<VerificationStatus> {
  const attempt = await findGatewayAttempt(prisma, "bkash", reference);
  if (!attempt || !hasCallbackProof(signature, attempt.callbackProof)) return 403;
  if (attempt.verifiedAt) return 200;
  if (attempt.status === "review") return 409;

  let evidence: Awaited<ReturnType<BkashProvider["executePayment"]>>;
  try {
    const token = await bkash.accessToken();
    const execute = await prisma.$transaction(async (transaction) => {
      await lockPaymentOrder(transaction, attempt.orderId);
      return (await claimBkashExecution(transaction, attempt.id, new Date())).count === 1;
    });
    evidence = await fetchVerifiedPayment(bkash, reference, token, execute);
  } catch {
    return 503;
  }
  if (!evidence) return 503;

  return settleOrReviewDuplicate(prisma, attempt, { provider: "bkash", ...evidence });
}

export async function verifySslcommerzIpn(
  prisma: PrismaClient, sslcommerz: SslcommerzProvider, reference: string, validationId: string,
): Promise<VerificationStatus> {
  const attempt = await findGatewayAttempt(prisma, "sslcommerz", reference);
  if (!attempt) return 403;
  if (attempt.verifiedAt) return attempt.gatewayValidationId === validationId ? 200 : 403;
  if (attempt.reviewReason) return 409;
  if (attempt.status === "initializing") return 503;

  let evidence: Awaited<ReturnType<SslcommerzProvider["verifyPayment"]>>;
  try {
    evidence = await sslcommerz.verifyPayment(validationId);
  } catch {
    return 503;
  }
  // Never mutate the referenced order using validation evidence belonging to another payment.
  if (!evidence || evidence.reference !== reference || evidence.validationId !== validationId) return 403;
  return settleOrReviewDuplicate(prisma, attempt, { provider: "sslcommerz", ...evidence });
}
